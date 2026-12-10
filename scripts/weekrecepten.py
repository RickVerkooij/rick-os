"""Recommend original Dutch recipes using public publisher indexes and metadata."""
import argparse
import hashlib
import html
import json
import re
import sys
import time
from collections import defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

from kookversies import complete

LIVE = "https://rickverkooij.github.io/rick-os/recepten/weekaanbod.json"
AGENT = "RickOSWeekrecepten/1.0 (https://github.com/RickVerkooij/rick-os)"
SOURCES = {
    "www.lekkerensimpel.com": "Lekker en Simpel",
    "www.leukerecepten.nl": "Leuke Recepten",
    "www.voedingscentrum.nl": "Voedingscentrum",
}
SEARCHES = ("kip rijst", "pasta kip", "pasta gehakt", "aardappel gehakt", "kip aardappel", "rijst groenten")
TAGS = {
    "kip": r"\bkip\w*",
    "gehakt": r"\bgehakt\w*|\bbolognese\b",
    "pasta": r"\bpasta\w*|\bspaghetti\b|\bpenne\b|\bmacaroni\b|\borzo\b|\blasagne\b",
    "rijst": r"\brijst\w*|\bnasi\b|\brisotto\b",
    "aardappel": r"\baardappel\w*|\bkrieltjes\b|\bstamppot\b",
    "vis": r"\bzalm\b|\btonijn\b|\bkabeljauw\b|\bvis\b",
    "peulvruchten": r"\blinzen\b|\bkikkererwten\b|\bbonen\b",
    "tofu": r"\btofu\b",
}
GREENS = r"\bgroent\w*|\bbroccoli\b|\bcourgette\b|\bpaprika\b|\bspinazie\b|\bprei\b|\btomaten?\b|\bwortel\w*|\bbloemkool\b"
REJECT = r"\b(recepten|weekmenu|verzameling|dessert|taart|cake|koekjes|cocktail|drankje|borrelhapjes|sausjes|ontbijt|review)\b"
LAST = {}


def get(url, maximum=8_000_000):
    host = urlsplit(url).hostname
    delay = LAST.get(host, 0) + .3 - time.monotonic()
    if delay > 0:
        time.sleep(delay)
    LAST[host] = time.monotonic()
    with urlopen(Request(url, headers={"User-Agent": AGENT}), timeout=12) as result:
        body = result.read(maximum + 1)
    if len(body) > maximum:
        raise ValueError(f"Te groot antwoord van {host}")
    return body


def canonical(url):
    address = urlsplit(url)
    if address.scheme != "https" or address.hostname not in SOURCES:
        return None
    path = address.path
    if not path or path == "/" or path.startswith(("/wp-", "/tag/", "/category/")):
        return None
    if address.hostname == "www.leukerecepten.nl" and not path.startswith("/recepten/"):
        return None
    if address.hostname == "www.voedingscentrum.nl" and "/gezond-recept/" not in path:
        return None
    return urlunsplit(("https", address.hostname, path.rstrip("/") if path.endswith(".aspx/") else path, "", ""))


def xml(url):
    return ElementTree.fromstring(get(url))


def rss(url):
    return [(entry.findtext("link", ""), entry.findtext("title", "")) for entry in xml(url).findall(".//item")]


def sitemap_urls(host):
    home = f"https://{host}"
    start = [home + "/sitemap_index.xml", home + "/sitemap.xml", home + "/wp-sitemap.xml"]
    try:
        robots = get(home + "/robots.txt", 100_000).decode("utf-8", "replace")
        start = [line.split(":", 1)[1].strip() for line in robots.splitlines() if line.lower().startswith("sitemap:")] + start
    except (OSError, ValueError):
        pass
    for url in dict.fromkeys(start):
        if urlsplit(url).hostname != host:
            continue
        try:
            root = xml(url)
        except (OSError, ValueError, ElementTree.ParseError):
            continue
        if root.tag.endswith("urlset"):
            return [element.findtext("{*}loc", "") for element in root.findall("{*}url")]
        children = [element.findtext("{*}loc", "") for element in root.findall("{*}sitemap")]
        allowed = [link for link in children if urlsplit(link).hostname == host and
                   re.search(r"recept|recipe|post|sitemap", urlsplit(link).path, re.I) and
                   not re.search(r"tag|category|author|users|product|image", urlsplit(link).path, re.I)]
        results = []
        for child in allowed[-6:]:
            try:
                results.extend(element.findtext("{*}loc", "") for element in xml(child).findall("{*}url"))
            except (OSError, ValueError, ElementTree.ParseError):
                continue
        if results:
            return results
    return []


def slug_title(url):
    path = unquote(urlsplit(url).path.strip("/").split("/")[-1])
    return path.removesuffix(".aspx").replace("-", " ").capitalize()


def affinity(title):
    if re.search(REJECT, title, re.I):
        return 0
    tags = {tag for tag, pattern in TAGS.items() if re.search(pattern, title, re.I)}
    if not tags:
        return 0
    required = tags & {"kip", "gehakt", "pasta", "rijst", "aardappel"}
    return 3 * len(required) + len(tags) + (2 if re.search(GREENS, title, re.I) else 0)


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.collect = False
        self.raw = []
        self.recipes = []
        self.heading = None

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "meta" and attributes.get("property") == "og:title":
            self.heading = attributes.get("content")
        self.collect = tag == "script" and attributes.get("type") == "application/ld+json"
        if self.collect:
            self.raw = []

    def handle_data(self, text):
        if self.collect:
            self.raw.append(text)

    def handle_endtag(self, tag):
        if tag != "script" or not self.collect:
            return
        self.collect = False
        try:
            self.walk(json.loads("".join(self.raw)))
        except ValueError:
            pass

    def walk(self, value):
        if isinstance(value, dict):
            kind = value.get("@type", [])
            if kind == "Recipe" or isinstance(kind, list) and "Recipe" in kind:
                self.recipes.append(value)
            for child in value.values():
                if isinstance(child, (dict, list)):
                    self.walk(child)
        if isinstance(value, list):
            for child in value:
                self.walk(child)


def minutes(value):
    match = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?", value or "")
    if not match:
        return None
    return (int(match[1] or 0) * 60 + int(match[2] or 0)) or None


def recipe_info(url, title):
    page = Page()
    page.feed(get(url, 4_000_000).decode("utf-8", errors="replace"))
    host = urlsplit(url).hostname
    if not page.recipes and host != "www.voedingscentrum.nl":
        return None
    data = page.recipes[0] if page.recipes else {}
    if not data and page.heading:
        title = page.heading.split("|", 1)[0].strip()
    title = html.unescape(str(data.get("name") or title)).strip()
    if not affinity(title):
        return None
    duration = minutes(data.get("totalTime"))
    prep, cook = minutes(data.get("prepTime")), minutes(data.get("cookTime"))
    if duration is None and prep is not None and cook is not None:
        duration = prep + cook
    if duration and duration > 70:
        return None
    ingredients = data.get("recipeIngredient", [])
    text = " ".join([title, *(value for value in ingredients if isinstance(value, str))])
    tags = [tag for tag, pattern in TAGS.items() if re.search(pattern, text, re.I)]
    if re.search(GREENS, text, re.I):
        tags.append("groenten")
    if set(tags) & {"kip", "gehakt", "vis", "peulvruchten", "tofu"}:
        tags.append("eiwitbron")
    if set(tags) & {"pasta", "rijst", "aardappel", "peulvruchten"}:
        tags.append("vullend")
    return {
        "id": "nl-" + hashlib.sha256(url.rstrip("/").encode()).hexdigest()[:16],
        "title": title, "emoji": "🍽️", "own": False, "n": None, "price": None, "time": duration,
        "ingredients": [], "steps": [], "tags": tags, "category": next(iter(tags), "Aanrader").capitalize(),
        "source": {"url": url, "publisher": SOURCES[host], "language": "nl", "linkOnly": True},
    }


def discover(host):
    candidates = {}
    home = f"https://{host}"
    if host == "www.lekkerensimpel.com":
        paths = ["/feed/", *["/?" + urlencode({"s": query, "feed": "rss2"}) for query in SEARCHES]]
    else:
        paths = ["/feed/"]
    for path in paths:
        try:
            for url, title in rss(home + path):
                link = canonical(url)
                if link and affinity(title):
                    candidates[link] = title
        except (OSError, ValueError, ElementTree.ParseError):
            continue
    for url in sitemap_urls(host):
        link = canonical(url)
        title = slug_title(url)
        if link and affinity(title):
            candidates.setdefault(link, title)
    print(f"{SOURCES[host]}: {len(candidates)} passende links gevonden", flush=True)
    buckets = defaultdict(deque)
    for link, title in sorted(candidates.items(), key=lambda item: affinity(item[1]), reverse=True):
        tags = {tag for tag, pattern in TAGS.items() if re.search(pattern, title, re.I)}
        bucket = next((name for name in ("gehakt", "rijst", "aardappel", "peulvruchten", "vis", "pasta", "kip", "tofu")
                       if name in tags), "overig")
        buckets[bucket].append((link, title))
    ordered = []
    while any(buckets.values()):
        ordered.extend(bucket.popleft() for bucket in buckets.values() if bucket)
    return ordered


def previous_feed():
    try:
        return json.loads(get(LIVE))
    except HTTPError as error:
        if error.code == 404:
            return {}
        raise


def generate():
    current = datetime.now(ZoneInfo("Europe/Amsterdam")).date()
    week = (current - timedelta(days=current.weekday())).isoformat()
    previous = previous_feed()
    history = previous.get("history", [])[-8:]
    if previous.get("week") == week and previous.get("kind") == "nl-bronnen":
        completed = [version for item in previous["recipes"] if (version := complete(item))]
        if len(completed) >= 15:
            return {**previous, "recipes": completed}
    seen = {key for entry in history[-5:] for key in entry["ids"]}
    titles, recipes = set(), []
    with ThreadPoolExecutor(max_workers=len(SOURCES)) as pool:
        groups = dict(zip(SOURCES, map(iter, pool.map(discover, SOURCES))))
    inspected = 0
    while groups and len(recipes) < 17 and inspected < 85:
        for host, group in tuple(groups.items()):
            candidate = next(group, None)
            if candidate is None:
                del groups[host]
                continue
            url, title = candidate
            key = "nl-" + hashlib.sha256(url.rstrip("/").encode()).hexdigest()[:16]
            if key in seen:
                continue
            inspected += 1
            try:
                source_recipe = recipe_info(url, title)
                recipe = complete(source_recipe) if source_recipe else None
            except (OSError, ValueError):
                continue
            if not recipe:
                continue
            normalized = re.sub(r"[^a-z0-9 ]", "", recipe["title"].lower())
            if normalized in titles:
                continue
            titles.add(normalized)
            seen.add(key)
            recipes.append(recipe)
            print(f"{len(recipes)}. {recipe['title']} · {recipe['time']} min · {url}", flush=True)
            if len(recipes) >= 17:
                break
    if len(recipes) < 15:
        raise ValueError(f"Slechts {len(recipes)} volledige Nederlandstalige kookversies samengesteld; het vorige aanbod blijft live.")
    return {"kind": "nl-bronnen", "week": week, "recipes": recipes,
            "history": [*history, {"week": week, "ids": [item["id"] for item in recipes]}]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    feed = generate()
    args.output.mkdir(parents=True, exist_ok=True)
    (args.output / "weekaanbod.json").write_text(json.dumps(feed, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(feed['recipes'])} Nederlandse aanraders voor de week van {feed['week']}")


if __name__ == "__main__":
    try:
        main()
    except (URLError, ValueError) as error:
        sys.exit(str(error))
