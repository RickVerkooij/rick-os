"""Convert public recipe measurements and translate only source text."""
import json
import re
import subprocess
from fractions import Fraction
from pathlib import Path
from tempfile import TemporaryDirectory

MEASURES = {
    "g": (1, "g"), "gram": (1, "g"), "kg": (1, "kg"), "kilogram": (1, "kg"),
    "ml": (1, "ml"), "milliliter": (1, "ml"), "millilitre": (1, "ml"),
    "l": (1, "l"), "liter": (1, "l"), "litre": (1, "l"),
    "cup": (236.588, "ml"), "fluid ounce": (29.5735, "ml"), "fl oz": (29.5735, "ml"),
    "ounce": (28.3495, "g"), "oz": (28.3495, "g"),
    "pound": (453.592, "g"), "lb": (453.592, "g"),
    "tablespoon": (14.7868, "ml"), "tbsp": (14.7868, "ml"),
    "teaspoon": (4.92892, "ml"), "tsp": (4.92892, "ml"),
    "pint": (473.176, "ml"), "quart": (946.353, "ml"), "gallon": (3785.41, "ml"),
    "inch": (2.54, "cm"), "inches": (2.54, "cm"),
}
FRACTIONS = dict(zip("½⅓⅔¼¾⅛⅜⅝⅞", ["1/2", "1/3", "2/3", "1/4", "3/4", "1/8", "3/8", "5/8", "7/8"]))
UNITS = r"(?:fluid ounces?|fl\.?\s*oz\.?|kilograms?|kg|grams?|g|millilit(?:ers?|res?)|ml|lit(?:ers?|res?)|l|cups?|tablespoons?|tbsp\.?|teaspoons?|tsp\.?|pounds?|lbs?\.?|ounces?|oz\.?|pints?|quarts?|gallons?)"


def metric(amount, unit):
    key = " ".join(unit.lower().replace(".", "").split())
    factor, label = MEASURES.get(key, MEASURES.get(key.removesuffix("s"), (1, unit)))
    value = amount * factor
    return (round(value, 1) if factor != 1 else amount), label


def number(value):
    return f"{value:g}"


def expand_fractions(text):
    text = re.sub(r"(\d)([½⅓⅔¼¾⅛⅜⅝⅞])", r"\1 \2", text)
    return "".join(FRACTIONS.get(char, char) for char in text)


def original_measures(text):
    text = expand_fractions(text)
    text = re.sub(r"\b(\d{2,4})\s*(?:°\s*F|degrees?\s+F(?:ahrenheit)?\b|F\b)",
                  lambda match: f"{round((int(match[1]) - 32) * 5 / 9)} °C", text, flags=re.I)
    value = r"(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:\.\d+)?)"
    pattern = rf"(?<![\d./])({value})(?:\s*([-–])\s*({value}))?[\s-]*(\binch(?:es)?|{UNITS})(?![a-z])"

    def quantity(raw):
        return sum(float(Fraction(part)) for part in raw.split())

    def replace(match):
        try:
            first, label = metric(quantity(match[1]), match[4])
            second = metric(quantity(match[3]), match[4])[0] if match[3] else None
        except (ValueError, ZeroDivisionError):
            return match[0]
        return f"{number(first)}{'–' + number(second) if second is not None else ''} {label}"

    return re.sub(pattern, replace, text, flags=re.I)


def localize(feed, translate):
    recipes = [recipe for recipe in feed["recipes"] if recipe["source"].get("language") != "nl"]
    if not recipes:
        return feed
    originals = []
    fields = []
    for recipe in recipes:
        originals.append({"title": recipe["title"], "ingredients": recipe["ingredients"], "steps": recipe["steps"]})
        fields.extend([recipe["title"], *(original_measures(row[2]) for row in recipe["ingredients"]),
                       *(original_measures(step) for step in recipe["steps"])])
    translations = iter(translate(fields))
    for recipe, original in zip(recipes, originals):
        recipe["title"] = next(translations)
        ingredients = []
        for amount, unit, _ in recipe["ingredients"]:
            label = next(translations)
            amount, unit = metric(amount, unit) if amount is not None else (None, "")
            ingredients.append([amount, unit, label])
        recipe["ingredients"] = ingredients
        recipe["steps"] = [next(translations) for _ in recipe["steps"]]
        recipe["source"].update(language="nl", original=original)
    return feed


def model_translate(fields):
    script = Path(__file__).with_name("vertaal-weekrecepten.mjs")
    with TemporaryDirectory() as directory:
        path = Path(directory) / "openbare-receptteksten.json"
        path.write_text(json.dumps(fields, ensure_ascii=False), encoding="utf-8")
        data = subprocess.run(["node", str(script), str(path)], check=True, stdout=subprocess.PIPE,
                              text=True, timeout=600).stdout
    values = json.loads(data)
    if len(values) != len(fields) or not all(isinstance(value, str) and value.strip() for value in values):
        raise ValueError("De Nederlandse vertaling is onvolledig.")
    return values
