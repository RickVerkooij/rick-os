"""Own Dutch cooking versions, independent of the linked publishers' wording."""
import re
from urllib.parse import urlsplit


def recipe(cell, minutes, ingredients, steps, title=None):
    rows = []
    for line in ingredients.split("|"):
        quantity, unit, name = line.split(" ", 2)
        rows.append([float(quantity), unit, name])
    return {"n": 2, "time": minutes, "ingredients": rows, "steps": steps,
            "illustration": cell, **({"title": title} if title else {})}


CHICKEN_DONE = "Laat de kip volledig garen tot een kerntemperatuur van 75 °C."
MINCE_DONE = "Gaar het gehakt volledig tot een kerntemperatuur van 75 °C."
FISH_DONE = "Laat de zalm doorgaren tot 63 °C in het midden."
WEEK = {
    "aardappelschotel-met-broccoli-en-kip.aspx": recipe(0, 40,
        "450 g aardappelen|300 g broccoli|250 g kipfilet|100 ml melk|40 g geraspte kaas|15 ml olie",
        ["Verwarm de oven voor op 200 °C. Snijd de aardappelen in dunne plakjes en kook ze 7 minuten voor. Kook de broccoli de laatste 3 minuten mee.",
         "Snijd de kip in blokjes, bak ze in de olie rondom aan en voeg ze met de groenten toe aan een ovenschaal.",
         "Schenk de melk erbij, strooi de kaas erover en bak ongeveer 20 minuten. Controleer de kip op 75 °C."]),
    "italiaanse-kip-met-groente-en-rijst.aspx": recipe(1, 30,
        "150 g rijst|250 g kipfilet|1 st courgette|1 st paprika|200 g passata|2 tl gedroogde Italiaanse kruiden|15 ml olie",
        ["Kook de rijst volgens de verpakking. Snijd de kip, courgette en paprika in stukken.",
         "Bak de kip in de olie. Voeg de groenten toe en bak ze ongeveer 5 minuten mee.",
         "Voeg passata en kruiden toe en laat zacht stoven. " + CHICKEN_DONE + " Serveer met de rijst."]),
    "kip-hawai-met-rijst": recipe(2, 30,
        "150 g rijst|250 g kipfilet|1 st rode paprika|200 g ananasstukjes|100 ml water|30 ml sojasaus|1 tl maïzena|15 ml olie",
        ["Kook de rijst volgens de verpakking. Bak blokjes kip en reepjes paprika in de olie.",
         "Roer water, sojasaus en maïzena koud door elkaar. Voeg het mengsel en de ananas toe en breng het kort aan de kook.",
         CHICKEN_DONE + " Schep de kip en saus op de rijst."]),
    "rijstovenschotel-met-courgette-gehakt-en-prei.aspx": recipe(3, 40,
        "150 g rijst|250 g rundergehakt|1 st courgette|1 st prei|250 g passata|50 g geraspte kaas",
        ["Verwarm de oven voor op 200 °C. Kook de rijst. Snijd de courgette en gewassen prei klein.",
         "Bak het gehakt rul, doe de groenten erbij en laat ze 5 minuten meebakken. " + MINCE_DONE,
         "Meng de rijst, het gehaktmengsel en de passata in een ovenschaal. Strooi kaas erover en bak ongeveer 15 minuten."]),
    "penne-met-romige-spinazie-en-zalm.aspx": recipe(4, 25,
        "180 g penne|200 g zalmfilet|250 g spinazie|100 ml kookroom|1 teen knoflook|15 ml olie",
        ["Kook de penne. Fruit de knoflook kort in olie en voeg de spinazie hand voor hand toe.",
         "Schenk kookroom erbij en leg blokjes zalm in de saus. " + FISH_DONE,
         "Meng de penne met de saus. Voeg wat pastawater toe als de saus te dik is."]),
    "stoofpot-met-kip-groente-en-kikkererwten.aspx": recipe(5, 35,
        "250 g kipfilet|240 g kikkererwten uit blik, uitgelekt|1 st paprika|1 st wortel|300 g tomatenblokjes|1 tl komijn|15 ml olie",
        ["Snijd de kip en groenten klein. Bak de kip aan in olie en bak de paprika en wortel kort mee.",
         "Voeg tomaten, komijn en afgespoelde kikkererwten toe. Laat met deksel 15 minuten zacht stoven.",
         CHICKEN_DONE + " Laat de saus zonder deksel verder inkoken als die te dun is."]),
    "kippensoep-met-kikkererwten": recipe(6, 35,
        "200 g kipfilet|240 g kikkererwten uit blik, uitgelekt|2 st wortels|1 st prei|750 ml kippenbouillon",
        ["Snijd de gewassen prei en de wortels. Breng de bouillon aan de kook en laat de groenten 8 minuten zacht koken.",
         "Voeg blokjes kip en afgespoelde kikkererwten toe en laat de soep nog 10 minuten zacht koken.",
         "Controleer of de kip 75 °C is. Proef de bouillon voordat je zout toevoegt."]),
    "gegrilde-kipfilet-met-komkommersalsa-bloemkool-en-rosti.aspx": recipe(7, 40,
        "250 g kipfilet|400 g aardappelen|300 g bloemkool|1 st komkommer|15 ml citroensap|25 ml olie",
        ["Rasp de aardappelen, knijp ze droog en druk ze in een koekenpan met olie tot twee dunne rösti. Bak beide kanten goudbruin en laat vanbinnen gaar worden.",
         "Kook de bloemkoolroosjes beetgaar. Snijd de komkommer in kleine blokjes en meng met het citroensap.",
         "Bak de kipfilet in een grillpan of koekenpan. " + CHICKEN_DONE + " Serveer met de rösti, komkommer en bloemkool."]),
    "bulgur-met-groente-tofu-en-noten.aspx": recipe(8, 25,
        "150 g bulgur|200 g stevige tofu|1 st paprika|1 st courgette|30 g ongezouten cashewnoten|30 ml sojasaus|15 ml olie",
        ["Bereid de bulgur. Dep de tofu droog, snijd in blokjes en bak die rondom bruin.",
         "Snijd de paprika en courgette en bak ze op hoog vuur beetgaar.",
         "Meng met de bulgur, tofu en sojasaus. Strooi de grofgehakte noten er op het laatst over."]),
    "bakplaat-met-kip-aardappel-en-broccoli": recipe(9, 40,
        "450 g aardappelen|250 g kipfilet|300 g broccoli|25 ml olie|2 tl paprikapoeder",
        ["Verwarm de oven voor op 210 °C. Snijd de aardappelen in kleine partjes, meng met de helft van de olie en rooster ze 15 minuten.",
         "Meng blokjes kip en broccoliroosjes met de resterende olie en het paprikapoeder. Verdeel rond de aardappelen.",
         "Rooster nog ongeveer 18 minuten. Controleer of de aardappelen gaar zijn en de kip 75 °C is."]),
    "franse-stamppot-met-bloemkool-en-kip.aspx": recipe(10, 30,
        "450 g kruimige aardappelen|350 g bloemkool|250 g kipfilet|75 ml melk|1 tl Provençaalse kruiden|15 ml olie",
        ["Kook de aardappelen in stukken gaar. Voeg de bloemkoolroosjes na ongeveer 10 minuten toe en kook ze zacht.",
         "Bak reepjes kip in olie met de kruiden. " + CHICKEN_DONE,
         "Giet de groenten af, stamp ze grof met de warme melk en verdeel de kip erover."]),
    "penne-met-groente-kipmix.aspx": recipe(11, 25,
        "180 g penne|250 g kipfilet|300 g roerbakgroente|200 g passata|15 ml olie",
        ["Kook de penne. Snijd de kip klein en bak rondom bruin.",
         "Bak de groenten kort mee. Voeg passata toe en laat enkele minuten zacht pruttelen. " + CHICKEN_DONE,
         "Schep de penne door de kip-groentesaus."]),
    "rijst-met-geroosterde-groente-kip-en-tzatziki.aspx": recipe(12, 35,
        "150 g rijst|250 g kipfilet|1 st paprika|1 st courgette|150 g yoghurt|0.5 st komkommer|1 teen knoflook|20 ml olie",
        ["Verwarm de oven voor op 220 °C. Snijd paprika en courgette in stukken en rooster ze met wat olie in circa 20 minuten gaar.",
         "Kook de rijst. Bak reepjes kip in de resterende olie. " + CHICKEN_DONE,
         "Rasp de komkommer, knijp hem uit en meng met yoghurt en fijngeraspte knoflook. Serveer bij de rijst, kip en groenten."]),
    "chinese-gehaktballetjes-met-rijst.aspx": recipe(13, 30,
        "150 g rijst|250 g rundergehakt|1 st paprika|1 st wortel|30 ml sojasaus|1 tl geraspte gember|15 ml olie",
        ["Kook de rijst. Meng gehakt met gember en een derde van de sojasaus en vorm kleine balletjes.",
         "Bak de balletjes rondom bruin. Voeg fijngesneden paprika en wortel toe en bak tot de groenten beetgaar zijn.",
         MINCE_DONE + " Schep de resterende sojasaus door de pan en serveer met rijst."]),
    "penne-met-zalm-en-courgette.aspx": recipe(14, 25,
        "180 g penne|200 g zalmfilet|1 st courgette|100 ml kookroom|1 el citroensap|15 ml olie",
        ["Kook de penne. Bak courgette in halve plakjes in olie tot ze licht kleuren.",
         "Voeg de room en stukjes zalm toe en laat zacht garen. " + FISH_DONE,
         "Meng de penne door de saus en breng op smaak met citroensap."]),
    "bruine-bonen-met-kleurige-groente.aspx": recipe(15, 25,
        "300 g bruine bonen uit blik, uitgelekt|1 st rode paprika|1 st gele paprika|1 st wortel|200 g tomatenblokjes|1 tl paprikapoeder|15 ml olie",
        ["Snijd de paprika's en wortel klein. Bak de wortel in olie 4 minuten en voeg de paprika's toe.",
         "Voeg tomatenblokjes, paprikapoeder en afgespoelde bonen toe. Laat 10 minuten zacht koken tot de wortel gaar is.",
         "Proef en voeg naar wens peper toe. Laat de pan zonder deksel iets inkoken als je een dikkere stoof wilt."]),
    "kipspiesjes-met-couscous-en-groente.aspx": recipe(16, 30,
        "150 g couscous|250 g kipfilet|1 st courgette|1 st paprika|1 tl paprikapoeder|20 ml olie",
        ["Bereid de couscous. Snijd de kip in gelijke blokjes en rijg ze aan spiesjes. Bestrijk ze met olie en paprikapoeder.",
         "Bak de spiesjes in een grillpan of koekenpan en draai ze geregeld om. " + CHICKEN_DONE,
         "Bak plakjes courgette en paprika in een aparte pan beetgaar. Serveer met de couscous en kipspiesjes."]),
}

# These methods are original variations for new, live source suggestions.
def variation(title, tags):
    protein = "kip" if "kip" in tags else "gehakt" if "gehakt" in tags else "bonen" if "peulvruchten" in tags else None
    if not protein:
        return None
    title = title.lower()
    vegetables = ["paprika", "courgette"] if not re.search(r"broccoli|spinazie|prei|wortel", title) else [
        name for name in ("broccoli", "spinazie", "prei", "wortel") if name in title
    ]
    vegetables = (vegetables + ["paprika"])[:2] if len(vegetables) == 1 else vegetables
    veg = " en ".join(vegetables)
    veg_rows = "|".join(f"150 g {name}" for name in vegetables)
    base = next((name for name in ("rijst", "aardappel", "pasta") if name in tags), None)
    if base is None:
        return None
    names = {"kip": ("250 g kipfilet", "kip"), "gehakt": ("250 g rundergehakt", "gehakt"),
             "bonen": ("240 g bruine bonen uit blik, uitgelekt", "bonen")}
    ingredient, name = names[protein]
    pan = {
        "kip": "Snijd de kip klein en bak de blokjes rondom aan in olie.",
        "gehakt": "Bak het gehakt rul in de olie.",
        "bonen": "Spoel de bonen af en laat ze uitlekken. Bak de gesneden groenten in de olie."
    }[protein]
    ready = {"kip": CHICKEN_DONE, "gehakt": MINCE_DONE, "bonen": "Laat de bonen goed doorwarmen."}[protein]
    base_rows = {"rijst": "150 g rijst", "aardappel": "450 g aardappelen", "pasta": "180 g pasta"}
    first = ("Snijd de aardappelen in blokjes en kook ze in 12 minuten gaar." if base == "aardappel"
             else f"Kook de {base} volgens de verpakking.")
    follow = (f"Voeg {veg} in kleine stukken toe en bak 5 minuten mee." if protein != "bonen"
              else "Voeg de bonen toe zodra de groenten beetgaar zijn.")
    base_label = "Aardappelpan" if base == "aardappel" else base.capitalize()
    illustration = {
        ("rijst", "kip"): 17, ("rijst", "gehakt"): 20, ("rijst", "bonen"): 21,
        ("aardappel", "kip"): 22, ("aardappel", "gehakt"): 18, ("aardappel", "bonen"): 23,
        ("pasta", "kip"): 24, ("pasta", "gehakt"): 25, ("pasta", "bonen"): 19,
    }[base, protein]
    return recipe(illustration, 30,
        f"{base_rows[base]}|{ingredient}|{veg_rows}|200 g tomatenblokjes|15 ml olie|1 tl paprikapoeder",
        [first, pan, follow + " Voeg de tomaten en het paprikapoeder toe. Laat kort pruttelen. " + ready,
         f"Serveer de saus met de {'aardappelen' if base == 'aardappel' else base}."],
        title=f"{base_label} met {name}, {veg}")


def complete(item, use_variation=True):
    if item.get("ingredients") and item.get("steps"):
        return item
    slug = urlsplit(item["source"]["url"]).path.strip("/").split("/")[-1]
    result = WEEK.get(slug)
    if result is None and use_variation:
        result = variation(item["title"], item["tags"])
    if result is None:
        return None
    return {**item, **result, "source": {**item["source"], "linkOnly": False, "kookversie": True}}
