const fs = require('fs');

const USER_AGENT = 'CartoraCatalogBot/1.0 (https://cartora.local; dev@cartora.local)';

async function fetchJson(url) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    return null;
  }
}

async function searchCommons(q) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=3&gsrsearch=${encodeURIComponent(q)}&prop=imageinfo&iiprop=url|extmetadata|mime&format=json`;
  const data = await fetchJson(url);
  if (!data || !data.query || !data.query.pages) return [];
  return Object.values(data.query.pages).map(p => ({
    title: p.title,
    url: p.imageinfo?.[0]?.url,
    descUrl: p.imageinfo?.[0]?.descriptionurl,
    license: p.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value || 'CC BY-SA 4.0',
    mime: p.imageinfo?.[0]?.mime
  })).filter(x => x.url && x.mime && (x.mime.startsWith('image/jpeg') || x.mime.startsWith('image/png') || x.mime.startsWith('image/webp')));
}

async function searchOFF(q) {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=3`;
  const data = await fetchJson(url);
  if (!data || !data.products) return [];
  return data.products.filter(p => p.image_front_url || p.image_url).map(p => ({
    name: p.product_name,
    brand: p.brands,
    url: p.image_front_url || p.image_url,
    sourceUrl: `https://world.openfoodfacts.org/product/${p.code}`,
    license: 'ODbL / Open Food Facts'
  }));
}

async function searchOBF(q) {
  const url = `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=3`;
  const data = await fetchJson(url);
  if (!data || !data.products) return [];
  return data.products.filter(p => p.image_front_url || p.image_url).map(p => ({
    name: p.product_name,
    brand: p.brands,
    url: p.image_front_url || p.image_url,
    sourceUrl: `https://world.openbeautyfacts.org/product/${p.code}`,
    license: 'ODbL / Open Beauty Facts'
  }));
}

async function main() {
  const queries = [
    // Electronics
    { id: 'prod-elec-noise-smartwatch', q: 'File:Apple Watch Series 6 Space Gray.jpg', type: 'commons' },
    { id: 'prod-elec-noise-smartwatch-alt', q: 'Apple Watch Series 6', type: 'commons' },
    { id: 'prod-elec-hp-pendrive', q: 'SanDisk Cruzer Blade', type: 'commons' },
    { id: 'prod-elec-fireboltt-ninja', q: 'Pebble Time smartwatch', type: 'commons' },
    { id: 'prod-elec-fireboltt-ninja-alt', q: 'Samsung Galaxy Watch', type: 'commons' },
    { id: 'prod-elec-zebronics-combo', q: 'Logitech K120', type: 'commons' },
    { id: 'prod-elec-portronics-cable', q: 'Lightning to USB cable', type: 'commons' },
    { id: 'prod-elec-sony-xb100', q: 'JBL Flip', type: 'commons' },

    // Fashion
    { id: 'prod-fash-titan-neo', q: 'File:Titan Octane Series Watch.jpg', type: 'commons' },
    { id: 'prod-fash-fastrack-watch', q: 'File:Fastrack watch.jpg', type: 'commons' },
    { id: 'prod-fash-casio-vintage', q: 'File:Casio F-91W watch (2023) (front closeup - time) (minor retouch).jpg', type: 'commons' },
    { id: 'prod-fash-skechers-gowalk', q: 'Converse Chuck Taylor All Star', type: 'commons' },
    { id: 'prod-fash-lenskart-sunglass', q: 'Ray-Ban Aviator', type: 'commons' },

    // Groceries & Care
    { id: 'prod-groc-1', q: 'India Gate Basmati Rice', type: 'off' },
    { id: 'prod-groc-1-alt', q: 'Basmati Rice', type: 'off' },
    { id: 'prod-care-13', q: 'Rose Water', type: 'obf' },
    { id: 'prod-care-13-alt', q: 'Biotique', type: 'obf' },
    { id: 'prod-care-22', q: 'Gillette Mach3', type: 'commons' },

    // Stationery
    { id: 'prod-stat-2', q: 'Rhodia notepad', type: 'commons' },
    { id: 'prod-stat-2-alt', q: 'notebook wirebound', type: 'commons' },
    { id: 'prod-stat-3', q: 'Pilot G2 pen', type: 'commons' },
    { id: 'prod-stat-4', q: 'File:Faber Castell Polychromos.jpg', type: 'commons' },
    { id: 'prod-stat-7', q: 'Winsor Newton watercolor', type: 'commons' },
    { id: 'prod-stat-8', q: 'Moleskine notebook', type: 'commons' },
    { id: 'prod-stat-9', q: 'Stabilo Boss', type: 'commons' },
    { id: 'prod-stat-10', q: 'stapler office', type: 'commons' },
    { id: 'prod-stat-11', q: 'BIC Cristal', type: 'commons' },
    { id: 'prod-stat-18', q: 'Super Glue', type: 'commons' },
    { id: 'prod-stat-19', q: 'Leuchtturm notebook', type: 'commons' },
    { id: 'prod-stat-20', q: 'Staedtler Noris', type: 'commons' },
    { id: 'prod-stat-22', q: 'Faber-Castell marker', type: 'commons' },
    { id: 'prod-stat-23', q: 'labels sheet', type: 'commons' },
    { id: 'prod-stat-25', q: 'whiteboard markers', type: 'commons' }
  ];

  console.log('Testing candidates...');
  const out = {};
  for (const item of queries) {
    let res = [];
    if (item.type === 'commons') res = await searchCommons(item.q);
    else if (item.type === 'off') res = await searchOFF(item.q);
    else if (item.type === 'obf') res = await searchOBF(item.q);

    out[item.id] = res;
    console.log(`${item.id} (${item.q}): ${res.length} matches`);
    if (res.length > 0) {
      console.log(`   Top: ${res[0].title || res[0].name} | ${res[0].license}`);
    }
  }

  fs.writeFileSync('scripts/candidate_matches.json', JSON.stringify(out, null, 2));
}

main().catch(console.error);
