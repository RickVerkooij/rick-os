"""Refresh only exact AH product and pack matches in the Pages output."""
import hashlib
import json
import sys
from datetime import date
from pathlib import Path
from urllib.parse import quote_plus
from urllib.request import urlopen


def read_price(html, product):
    text = html.replace(r'\"', '"')
    marker = '{"id":%d,"title":' % product['id']
    start = text.find(marker)
    if start < 0:
        return None
    item, _ = json.JSONDecoder().raw_decode(text[start:])
    if item['salesUnitSize'] != product['size'] or item['title'] != product['title']:
        return None
    amount = item['priceV2']['now']['amount']
    if type(amount) in (float, int) and 0 < amount < 1000:
        return amount


def refresh(folder):
    path = folder / 'prijzen.js'
    products = json.loads(path.read_text().split(' = ', 1)[1].strip().rstrip(';'))
    updated = 0
    for product in products:
        query = quote_plus(product['query'].replace('+', ' '))
        try:
            with urlopen('https://www.ah.nl/zoeken?query=' + query, timeout=6) as response:
                price = read_price(response.read().decode(), product)
        except (OSError, ValueError, TypeError, KeyError):
            price = None
        if price:
            product.update(price=price, date=date.today().isoformat())
            updated += 1
        if not updated and products.index(product) >= 4:
            break
    print(f'AH: {updated}/{len(products)} prijzen gecontroleerd. Overige behouden hun peildatum.')
    if updated:
        data = json.dumps(products, ensure_ascii=False)
        path.write_text('const ahProducts = ' + data + ';\n')
        worker = folder / 'sw.js'
        digest = hashlib.sha256(data.encode()).hexdigest()[:16]
        worker.write_text(worker.read_text().replace('CACHE_PREFIX + ', f"CACHE_PREFIX + '{digest}-' + ", 1))


if __name__ == '__main__':
    refresh(Path(sys.argv[1]))
