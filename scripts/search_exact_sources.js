const fs = require('fs');

const USER_AGENT = 'CartoraCatalogBot/1.0 (https://cartora.local; dev@cartora.local)';

async function searchCommons(query, limit = 5) {
  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=${limit}&gsrsearch=${encodeURIComponent(query)}&prop=imageinfo&iiprop=url|extmetadata|mime&format=json`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = await res.json();
    if (!data.query || !data.query.pages) return [];
    return Object.values(data.query.pages).map(p => ({
      title: p.title,
      url: p.imageinfo?.[0]?.url,
      descUrl: p.imageinfo?.[0]?.descriptionurl,
      license: p.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value || 'CC BY-SA',
      mime: p.imageinfo?.[0]?.mime
    })).filter(x => x.mime && (x.mime.startsWith('image/jpeg') || x.mime.startsWith('image/png') || x.mime.startsWith('image/webp')));
  } catch (err) {
    return [];
  }
}

async function searchOpenFoodFacts(term) {
  try {
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(term)}&search_simple=1&action=process&json=1&page_size=5`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.products || []).filter(p => p.image_front_url || p.image_url).map(p => ({
      name: p.product_name,
      brand: p.brands,
      url: p.image_front_url || p.image_url,
      sourceUrl: `https://world.openfoodfacts.org/product/${p.code}`,
      license: 'ODbL / Open Food Facts'
    }));
  } catch (err) {
    return [];
  }
}

async function searchOpenBeautyFacts(term) {
  try {
    const url = `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(term)}&search_simple=1&action=process&json=1&page_size=5`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.products || []).filter(p => p.image_front_url || p.image_url).map(p => ({
      name: p.product_name,
      brand: p.brands,
      url: p.image_front_url || p.image_url,
      sourceUrl: `https://world.openbeautyfacts.org/product/${p.code}`,
      license: 'ODbL / Open Beauty Facts'
    }));
  } catch (err) {
    return [];
  }
}

async function run() {
  const pendingIds = [
    'prod-watches',
    'prod-elec-noise-smartwatch',
    'prod-elec-hp-pendrive',
    'prod-elec-fireboltt-ninja',
    'prod-elec-zebronics-combo',
    'prod-elec-portronics-cable',
    'prod-elec-sony-xb100',
    'prod-fash-titan-neo',
    'prod-fash-fastrack-watch',
    'prod-fash-casio-vintage',
    'prod-fash-skechers-gowalk',
    'prod-fash-lenskart-sunglass',
    'prod-groc-1',
    'prod-groc-22',
    'prod-groc-25',
    'prod-care-8',
    'prod-care-13',
    'prod-care-22',
    'prod-stat-2',
    'prod-stat-3',
    'prod-stat-4',
    'prod-stat-7',
    'prod-stat-8',
    'prod-stat-9',
    'prod-stat-10',
    'prod-stat-11',
    'prod-stat-18',
    'prod-stat-19',
    'prod-stat-20',
    'prod-stat-22',
    'prod-stat-23',
    'prod-stat-24',
    'prod-stat-25'
  ];

  console.log('Testing queries for items...');

  // Test Groceries
  console.log('\n--- GROCERIES ---');
  console.log('Daawat:', await searchOpenFoodFacts('Daawat'));
  console.log('MDH Chat Masala:', await searchOpenFoodFacts('MDH Chat Masala'));
  if ((await searchOpenFoodFacts('MDH Chat Masala')).length === 0) {
    console.log('MDH:', await searchOpenFoodFacts('MDH'));
  }
  console.log('Epigamia:', await searchOpenFoodFacts('Epigamia'));

  // Test Personal Care
  console.log('\n--- PERSONAL CARE ---');
  console.log('Loreal Absolut Repair:', await searchOpenBeautyFacts('Absolut Repair'));
  console.log('Kama Ayurveda:', await searchOpenBeautyFacts('Kama Ayurveda'));
  console.log('Bombay Shaving:', await searchOpenBeautyFacts('Bombay Shaving'));

  // Test Watches & Fashion
  console.log('\n--- FASHION & WATCHES ---');
  console.log('Fossil 47103208 info:', await searchCommons('File:A Fossil watch (47103208).jpeg'));
  console.log('Casio A168:', await searchCommons('Casio A168'));
  console.log('Skechers GOwalk:', await searchCommons('Skechers'));
  console.log('Titan watch:', await searchCommons('Titan watch'));
  console.log('Fastrack:', await searchCommons('Fastrack watch'));

  // Test Electronics
  console.log('\n--- ELECTRONICS ---');
  console.log('HP USB drive:', await searchCommons('HP USB drive'));
  console.log('Sony SRS-XB:', await searchCommons('Sony SRS'));

  // Test Stationery
  console.log('\n--- STATIONERY ---');
  console.log('Pilot Hi-Tecpoint:', await searchCommons('Pilot Hi-Tecpoint'));
  console.log('Faber-Castell pencils:', await searchCommons('Faber-Castell'));
  console.log('Kokuyo Campus:', await searchCommons('Kokuyo Campus'));
  console.log('Camlin:', await searchCommons('Camlin'));
  console.log('Kangaro:', await searchCommons('Kangaro'));
  console.log('Cello pen:', await searchCommons('Cello pen'));
  console.log('Fevikwik:', await searchCommons('Fevikwik'));
}

run().catch(console.error);
