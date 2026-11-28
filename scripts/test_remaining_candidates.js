const fs = require('fs');

const USER_AGENT = 'CartoraCatalogBot/1.0 (https://cartora.local; dev@cartora.local)';

async function checkUrl(url) {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(6000)
    });
    if (!res.ok) return { ok: false, status: res.status };
    const buf = Buffer.from(await res.arrayBuffer());
    return { ok: true, size: buf.length, type: res.headers.get('content-type') };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function searchOFF(q) {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=5`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.products || []).filter(p => p.image_front_url || p.image_url).map(p => ({
      name: p.product_name,
      brands: p.brands,
      code: p.code,
      url: p.image_front_url || p.image_url,
      sourceUrl: `https://world.openfoodfacts.org/product/${p.code}`
    }));
  } catch (e) {
    return [];
  }
}

async function searchCommonsFile(filename) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(filename)}&prop=imageinfo&iiprop=url|extmetadata|mime&format=json`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const data = await res.json();
    const page = Object.values(data.query?.pages || {})[0];
    if (!page || !page.imageinfo) return null;
    return {
      title: page.title,
      url: page.imageinfo[0].url,
      descUrl: page.imageinfo[0].descriptionurl,
      license: page.imageinfo[0].extmetadata?.LicenseShortName?.value || 'CC BY-SA 4.0',
      mime: page.imageinfo[0].mime
    };
  } catch (e) {
    return null;
  }
}

async function main() {
  console.log('Testing specific files on Commons...');
  const files = [
    'File:Charge 3.jpg',
    'File:SanDisk Cruzer Blade.jpg',
    'File:Pebble Time front.jpg',
    'File:Logitech K120 Keyboard.jpg',
    'File:Lightning to USB Cable.jpg',
    'File:JBL Flip 3 bluetooth speaker (DSCF2653).jpg',
    'File:Titan Octane Series Watch.jpg',
    'File:Watch fastrack.jpg',
    'File:Casio F-91W 5051.jpg',
    'File:Adidas Stan Smith 80s.jpg',
    'File:RayBanAviator.jpg',
    'File:Gillette Mach3 razor from Indonesia, 2015-08-03.jpg',
    'File:Faber Castell Polychromos.jpg',
    'File:Moleskine ruled notebook, inside view.jpg',
    'File:Stabilo boss original.jpg',
    'File:Stapler office.jpg',
    'File:4 Bic Cristal pens and caps.jpg',
    'File:Pritt stick on white background.jpg',
    'File:Olovke staedtler.JPG',
    'File:Stabilo Point 88.jpg',
    'File:Post-it.jpg',
    'File:Whiteboard marker and eraser.jpg',
    'File:Lamy Vista, Lamy Safari and Lamy AL-star.jpg',
    'File:PGrand wirebound notebook100.JPG',
    'File:Sharpie-marker-types.jpg',
    'File:Winsor & Newton Cotman Water Colours.jpg',
    'File:Rotring 600.jpg',
    'File:Parker Jotter.jpg'
  ];

  for (const f of files) {
    const res = await searchCommonsFile(f);
    if (res) {
      console.log(`[FOUND] ${f}: ${res.url?.slice(0, 70)}... (${res.license})`);
    } else {
      console.log(`[NOT FOUND] ${f}`);
    }
  }

  console.log('\nTesting Groceries on Open Food Facts...');
  const groc = await searchOFF('Basmati rice');
  console.log('Basmati search results:', groc.length);
  groc.forEach(g => console.log('  -', g.name, '|', g.brands, '|', g.code, '|', g.url?.slice(0, 60)));

  const fortune = await searchOFF('Fortune');
  console.log('Fortune search results:', fortune.length);
  fortune.forEach(g => console.log('  -', g.name, '|', g.brands, '|', g.code, '|', g.url?.slice(0, 60)));

  const aashirvaad = await searchOFF('Aashirvaad');
  console.log('Aashirvaad search results:', aashirvaad.length);
  aashirvaad.forEach(g => console.log('  -', g.name, '|', g.brands, '|', g.code, '|', g.url?.slice(0, 60)));
}

main().catch(console.error);
