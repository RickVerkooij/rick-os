"""Download and publish a new, attributed Wikibooks cookbook selection."""
import argparse
import hashlib
import html
import json
import re
import sys
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta
from fractions import Fraction
from html.parser import HTMLParser
from pathlib import Path
from random import Random
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

BOOK = "https://en.wikibooks.org"
COMMONS = "https://commons.wikimedia.org"
LIVE = "https://rickverkooij.github.io/rick-os/recepten"
AGENT = "RickOSWeekrecepten/1.0 (https://github.com/RickVerkooij/rick-os)"
MINIMUM, TARGET = 15, 17
LAST_REQUEST = {}
SEARCHES = [
    ("Kip", "chicken"), ("Gehakt", "ground beef"), ("Pasta", "pasta"),
    ("Rijst", "rice"), ("Aardappelen", "potato"), ("Peulvruchten", "beans"),
    ("Oost-Azië", "Chinese recipe"), ("Zuid-Azië", "Indian recipe"),
    ("Midden-Oosten", "Middle Eastern recipe"), ("Mexico", "Mexican recipe"),
    ("Groenten", "vegetable"), ("Vis", "fish"),
]
LICENSES = re.compile(r"^(CC BY(?:-SA)? [234]\.\d(?: [A-Z]{2})?|CC0|Public domain)$", re.I)


def get(url, maximum=8_000_000):
    host = urlparse(url).hostname
    for attempt in range(3):
        wait = LAST_REQUEST.get(host, 0) + .55 - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        LAST_REQUEST[host] = time.monotonic()
        try:
            request = Request(url, headers={"User-Agent": AGENT})
            with urlopen(request, timeout=18) as response:
                data = response.read(maximum + 1)
            if len(data) > maximum:
                raise ValueError(f"Ongeldig bestand: {urlparse(url).hostname}")
            return data
        except (HTTPError, URLError, TimeoutError) as error:
            if isinstance(error, HTTPError) and error.code not in {429, 500, 502, 503, 504}:
                raise
            if attempt == 2:
                raise
            retry_after = error.headers.get("Retry-After", "") if isinstance(error, HTTPError) else ""
            if retry_after.isdecimal() and int(retry_after) > 90:
                raise
            time.sleep(max(2 ** attempt, int(retry_after) if retry_after.isdecimal() else 0))


def api(site, **query):
    url = site + "/w/api.php?" + urlencode({"format": "json", "formatversion": "2", **query})
    data = json.loads(get(url))
    if "error" in data:
        raise ValueError(data["error"].get("info", "MediaWiki-fout"))
    return data


class CookbookHTML(HTMLParser):
    def __init__(self):
        super().__init__()
        self.heading = None
        self.section = None
        self.item = None
        self.depth = 0
        self.lists = defaultdict(list)
        self.text = []

    def handle_starttag(self, tag, attrs):
        if tag in {"h2", "h3", "h4"}:
            self.heading = []
        if tag == "li":
            if self.depth == 0:
                self.item = []
            self.depth += 1

    def handle_endtag(self, tag):
        if tag in {"h2", "h3", "h4"} and self.heading is not None:
            name = clean("".join(self.heading)).lower()
            if "ingredient" in name:
                self.section = "ingredients"
            elif re.match(r"^(procedure|directions|method|preparation|instructions|steps|cooking)", name):
                self.section = "steps"
            elif tag == "h2" or re.match(r"^(notes|variations|references|see also|tips|serving)", name):
                self.section = None
            self.heading = None
        if tag == "li" and self.depth:
            self.depth -= 1
            if self.depth == 0:
                item = clean("".join(self.item))
                if self.section and item:
                    self.lists[self.section].append(item)
                self.item = None

    def handle_data(self, value):
        self.text.append(value)
        if self.heading is not None:
            self.heading.append(value)
        if self.item is not None:
            self.item.append(value)


def clean(value):
    return " ".join(re.sub(r"\[(?:edit|\d+)\]", "", html.unescape(value)).split())


def plain(value):
    return clean(re.sub(r"<[^>]*>", " ", value or ""))


FRACTIONS = dict(zip("½⅓⅔¼¾⅛⅜⅝⅞", ["1/2", "1/3", "2/3", "1/4", "3/4", "1/8", "3/8", "5/8", "7/8"]))
UNIT = r"(kilograms?|kg|grams?|g|millilit(?:ers?|res?)|ml|lit(?:ers?|res?)|l|cups?|tablespoons?|tbsp\.?|teaspoons?|tsp\.?|pounds?|lbs?\.?|ounces?|oz\.?)"


def ingredient(line):
    normalized = re.sub(r"(\d)([½⅓⅔¼¾⅛⅜⅝⅞])", r"\1 \2", line)
    normalized = "".join(FRACTIONS.get(char, char) for char in normalized)
    match = re.match(rf"^(\d+\s+\d+/\d+|\d+/\d+|\d+(?:\.\d+)?)\s*({UNIT})?\s+(.+)$", normalized, flags=re.I)
    if not match or re.match(r"^[-–]|^to \d", match[4]):
        return [None, "", line]
    try:
        quantity = sum(float(Fraction(part)) for part in match[1].split())
    except (ValueError, ZeroDivisionError):
        return [None, "", line]
    return [quantity, match[2] or "", match[4]] if 0 < quantity < 10_000 else [None, "", line]


# Rekenprijzen in EUR per kg/l/stuk voor een grove boodschappenraming.
# Dit zijn expliciete modelaannames, geen gemeten supermarktprijzen.
RATES = [
    (r"chicken", 9, None), (r"ground beef|minced beef|ground meat", 12, None),
    (r"fish|salmon|cod|tuna|shrimp", 15, None), (r"rice|pasta|noodle|flour", 2.5, None),
    (r"potato", 2, .4), (r"onion", 2, .25), (r"tomato", 4, .5),
    (r"carrot|cabbage|pepper|spinach|zucchini", 4, .55),
    (r"bean|lentil|chickpea", 4, None), (r"egg", None, .35),
    (r"milk|yogurt|cream", 2.5, None), (r"cheese", 12, None),
]
def estimated_price(ingredients, servings):
    if not servings:
        return None
    known = []
    for amount, unit, name in ingredients:
        if not amount:
            continue
        rate = next(((bulk, piece) for pattern, bulk, piece in RATES if re.search(pattern, name, re.I)), None)
        if not rate:
            continue
        bulk, piece = rate
        unit = unit.lower().rstrip(".")
        factor = (0.001 if unit in {"g", "gram", "grams", "ml", "milliliter", "milliliters", "millilitre", "millilitres"}
                  else 1 if unit in {"kg", "kilogram", "kilograms", "l", "liter", "liters", "litre", "litres"}
                  else .454 if unit in {"lb", "lbs", "pound", "pounds"} else .02835 if unit in {"oz", "ounce", "ounces"} else None)
        if bulk and factor:
            known.append(amount * factor * bulk)
        elif piece and not unit:
            known.append(amount * piece)
    if len(known) < max(2, len(ingredients) / 2):
        return None
    return max(.5, round((sum(known) / servings + .5) * 2) / 2)


def tags_for(items):
    text = " ".join(row[2] for row in items).lower()
    patterns = {
        "kip": r"chicken", "gehakt": r"ground beef|minced meat|ground meat",
        "pasta": r"pasta|spaghetti|macaroni|penne", "rijst": r"\brice\b", "aardappel": r"potato",
        "vis": r"fish|salmon|tuna|cod", "peulvruchten": r"lentil|beans|chickpea",
        "tofu": r"\btofu\b", "eiwitbron": r"chicken|beef|fish|tuna|salmon|beans|lentil|chickpea|\beggs?\b|tofu",
        "groenten": r"carrot|spinach|cabbage|pepper|broccoli|tomato|zucchini",
        "vullend": r"rice|potato|pasta|noodle|beans|lentil|chickpea",
    }
    return [tag for tag, pattern in patterns.items() if re.search(pattern, text)]


def parse_recipe(page):
    title = page["title"].split(":", 1)[-1]
    if re.search(r"\b(chai|tea|coffee|juice|smoothie|cocktail|cake|cookies?|ice cream|frosting|bread|canning)\b", title, re.I):
        return None
    parsed = api(BOOK, action="parse", pageid=page["pageid"], prop="text|revid", disableeditsection=1)["parse"]
    document = CookbookHTML()
    document.feed(parsed["text"])
    lines, steps = document.lists["ingredients"], document.lists["steps"]
    if not 3 <= len(lines) <= 35 or not 2 <= len(steps) <= 30 or any(len(line) > 1600 for line in lines + steps):
        return None
    text = clean(" ".join(document.text))
    serves = re.search(r"\b(?:servings?|serves|yield)\s*:?\s*(\d{1,2})\b(?!\s*[-–])", text, re.I)
    total = re.search(r"\b(?:cooking time|total time|time)\s*:?\s*(\d{1,3})\s*(minutes?|mins?|hours?|hrs?)\b(?!\s*(?:to|[-–]))", text, re.I)
    servings = int(serves[1]) if serves and 0 < int(serves[1]) <= 30 else None
    minutes = int(total[1]) * (60 if total[2].startswith(("h", "H")) else 1) if total else None
    ingredients = [ingredient(line) for line in lines]
    tags = tags_for(ingredients)
    if not set(tags).intersection({"vullend", "eiwitbron", "groenten"}):
        return None
    cuisine = next((name for pattern, name in [
        (r"chinese|cantonese|korean|japanese", "Oost-Azië"),
        (r"indonesian|thai|vietnamese|filipino", "Zuidoost-Azië"),
        (r"indian|pakistani|bengali|sri lankan", "Zuid-Azië"),
        (r"nigerian|ethiopian|ghanaian|moroccan", "Afrika"),
        (r"mexican|peruvian|brazilian|colombian", "Latijns-Amerika"),
        (r"lebanese|persian|turkish|iranian|middle eastern", "Midden-Oosten"),
        (r"italian|french|spanish|greek|german|polish|british", "Europa"),
    ] if re.search(rf"\b(?:{pattern})\b", title, re.I)), "")
    category = cuisine or next((tag.capitalize() for tag in tags if tag not in {"eiwitbron", "groenten", "vullend"}), "Wereldkeuken")
    return {
        "id": f"wiki-{page['pageid']}", "title": title,
        "emoji": "🍽️", "own": False, "n": servings, "price": estimated_price(ingredients, servings),
        "time": minutes if minutes and minutes < 720 else None,
        "ingredients": ingredients, "steps": steps, "tags": tags, "category": category,
        "source": {"url": f"{BOOK}/wiki/Special:PermanentLink/{parsed['revid']}", "license": "CC BY-SA 4.0"},
    }


def matching_photo(page):
    file = page["pageimage"]
    if not re.search(r"\.jpe?g$", file, re.I):
        return False
    # PageImages selects a lead image. Exclude generic decorations and flags.
    if re.search(r"\b(flag|symbol|icon|logo|map)\b", file, re.I):
        return False
    title = page["title"].split(":", 1)[-1].lower()
    words = set(re.findall(r"[a-z]{4,}", title)) - {"with", "style", "recipe", "cookbook"}
    return any(word in file.lower() for word in words)


def attach_photo(recipe, page, location):
    file = page["pageimage"]
    pages = api(COMMONS, action="query", titles=f"File:{file}", prop="imageinfo",
                iiprop="url|extmetadata", iiurlwidth=960,
                iiextmetadatafilter="Artist|LicenseShortName|LicenseUrl")["query"]["pages"]
    info = pages[0].get("imageinfo", [{}])[0]
    meta = info.get("extmetadata", {})
    license_name = plain(meta.get("LicenseShortName", {}).get("value"))
    license_url = meta.get("LicenseUrl", {}).get("value", "")
    author = plain(meta.get("Artist", {}).get("value"))
    thumb = info.get("thumburl", "")
    page_url = info.get("descriptionurl", "")
    if not (LICENSES.fullmatch(license_name) and author and
            thumb.startswith("https://upload.wikimedia.org/") and page_url.startswith(COMMONS + "/") and
            info.get("thumbwidth", 0) >= 450 and info.get("thumbheight", 0) >= 300):
        return False
    data = get(thumb, 2_500_000)
    if not data.startswith(b"\xff\xd8") or not data.endswith(b"\xff\xd9"):
        return False
    ident = hashlib.sha256(data).hexdigest()[:10]
    filename = f"{page['pageid']}-{ident}.jpg"
    (location / filename).write_bytes(data)
    recipe["photo"] = {
        "path": f"weekfoto/{filename}", "url": page_url, "author": author,
        "license": license_name, "licenseURL": license_url,
    }
    return True


def last_feed():
    try:
        return json.loads(get(LIVE + "/weekaanbod.json"))
    except HTTPError as error:
        if error.code == 404:
            return {}
        raise


def candidates(namespace, offset=0):
    groups = []
    for category, query in SEARCHES:
        pages = api(BOOK, action="query", generator="search", gsrsearch=query, gsrnamespace=namespace,
                    gsrlimit=40, gsroffset=offset, prop="pageimages", piprop="thumbnail|name", pithumbsize=960,
                    pilicense="free").get("query", {}).get("pages", [])
        pages = sorted(pages, key=lambda page: page.get("index", 999))
        groups.append((category, deque(page for page in pages if page.get("pageimage"))))
    return groups


def browse_cookbook(namespace, week):
    options = dict(action="query", generator="allpages", gapnamespace=namespace,
                   gaplimit=100, prop="pageimages", piprop="name", pilicense="free")
    if namespace == 0:
        options["gapprefix"] = "Cookbook:"
    continuation = {}
    selection = Random(week)
    for _ in range(30):
        data = api(BOOK, **options, **continuation)
        pages = [page for page in data.get("query", {}).get("pages", []) if page.get("pageimage")]
        selection.shuffle(pages)
        yield from pages
        continuation = data.get("continue")
        if not continuation:
            break


def restore_week(previous, location):
    for recipe in previous["recipes"]:
        path = recipe["photo"]["path"]
        if not re.fullmatch(r"weekfoto/\d+-[a-f0-9]{10}\.jpg", path):
            raise ValueError("Ongeldig pad in bestaand weekaanbod")
        data = get(f"{LIVE}/{path}", 2_500_000)
        if hashlib.sha256(data).hexdigest()[:10] != path[-14:-4]:
            raise ValueError(f"Foto komt niet overeen met het gepubliceerde aanbod: {path}")
        (location.parent / path).write_bytes(data)


def generate(output, force=False):
    now = datetime.now(ZoneInfo("Europe/Amsterdam"))
    week = (now.date() - timedelta(days=now.weekday())).isoformat()
    previous = last_feed()
    photos = output / "weekfoto"
    photos.mkdir(parents=True, exist_ok=True)
    if previous.get("week") == week and len(previous.get("recipes", [])) >= MINIMUM and not force:
        restore_week(previous, photos)
        return previous

    namespaces = api(BOOK, action="query", meta="siteinfo", siprop="namespaces")["query"]["namespaces"]
    namespace = next((entry["id"] for entry in namespaces.values() if entry.get("name") == "Cookbook"), 0)
    groups = candidates(namespace)
    print("Kandidaten met een hoofdafbeelding:", ", ".join(f"{name}={len(items)}" for name, items in groups), flush=True)
    history = previous.get("history", [])[-51:]
    seen = {key for entry in history[-8:] for key in entry["ids"]}
    seen.update(item["id"] for item in previous.get("recipes", []))
    used_names = {item["title"].casefold() for item in previous.get("recipes", [])}
    checked = set(seen)
    recipes = []

    def consider(page):
        if not page["title"].startswith("Cookbook:") or "/" in page["title"]:
            return
        key = f"wiki-{page['pageid']}"
        if key in checked or not matching_photo(page):
            return
        checked.add(key)
        try:
            recipe = parse_recipe(page)
            if recipe and recipe["title"].casefold() not in used_names and attach_photo(recipe, page, photos):
                recipes.append(recipe)
                used_names.add(recipe["title"].casefold())
                print(f"{len(recipes)}. {recipe['title']} ({recipe['category']})", flush=True)
        except (HTTPError, URLError, TimeoutError, ValueError, KeyError) as error:
            print(f"Bron overgeslagen: {page['title']} ({error})", file=sys.stderr)
        time.sleep(.15)

    def search(groups_to_visit):
        while any(items for _, items in groups_to_visit) and len(recipes) < TARGET:
            for _, items in groups_to_visit:
                if items and len(recipes) < TARGET:
                    consider(items.popleft())

    search(groups)
    if len(recipes) < MINIMUM:
        try:
            search(candidates(namespace, offset=40))
            if len(recipes) < MINIMUM:
                for page in browse_cookbook(namespace, week):
                    consider(page)
                    if len(recipes) >= TARGET or len(checked - seen) > 230:
                        break
        except (HTTPError, URLError, TimeoutError) as error:
            print(f"Aanvullende bronzoekactie tijdelijk onderbroken: {error}", file=sys.stderr)
    if len(recipes) < MINIMUM:
        raise ValueError(f"Slechts {len(recipes)} bruikbare recepten. Het vorige aanbod blijft gepubliceerd.")
    return {"week": week, "recipes": recipes, "history": [*history, {"week": week, "ids": [r["id"] for r in recipes]}]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    feed = generate(args.output, args.force)
    (args.output / "weekaanbod.json").write_text(json.dumps(feed, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(feed['recipes'])} recepten voor de week van {feed['week']}")


if __name__ == "__main__":
    main()
