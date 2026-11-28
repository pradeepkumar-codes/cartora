const fs = require('fs');

const USER_AGENT = 'CartoraCatalogBot/1.0 (https://cartora.local; dev@cartora.local)';

async function searchCommons(q) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=3&gsrsearch=${encodeURIComponent(q)}&prop=imageinfo&iiprop=url|extmetadata|mime&format=json`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = await res.json();
    if (!data.query || !data.query.pages) return [];
    return Object.values(data.query.pages).map(p => ({
      title: p.title,
      url: p.imageinfo?.[0]?.url,
      descUrl: p.imageinfo?.[0]?.descriptionurl,
      license: p.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value || 'CC BY-SA 4.0',
      mime: p.imageinfo?.[0]?.mime
    })).filter(x => x.url && x.mime && (x.mime.startsWith('image/jpeg') || x.mime.startsWith('image/png') || x.mime.startsWith('image/webp')));
  } catch (e) {
    return [];
  }
}

async function searchOFF(q) {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=3`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.products || []).filter(p => p.image_front_url || p.image_url).map(p => ({
      name: p.product_name,
      brand: p.brands,
      code: p.code,
      url: p.image_front_url || p.image_url,
      sourceUrl: `https://world.openfoodfacts.org/product/${p.code}`,
      license: 'ODbL / Open Food Facts'
    }));
  } catch (e) {
    return [];
  }
}

async function searchOBF(q) {
  const url = `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=3`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.products || []).filter(p => p.image_front_url || p.image_url).map(p => ({
      name: p.product_name,
      brand: p.brands,
      code: p.code,
      url: p.image_front_url || p.image_url,
      sourceUrl: `https://world.openbeautyfacts.org/product/${p.code}`,
      license: 'ODbL / Open Beauty Facts'
    }));
  } catch (e) {
    return [];
  }
}

async function main() {
  console.log('Testing specific targets...');

  console.log('\n--- 1. Wearables: Fitbit / Garmin ---');
  console.log('Fitbit Charge:', await searchCommons('Fitbit Charge 2'));
  console.log('Garmin Forerunner:', await searchCommons('Garmin Forerunner'));

  console.log('\n--- 2. Footwear: Stan Smith / Puma Suede ---');
  console.log('Adidas Stan Smith:', await searchCommons('Adidas Stan Smith'));
  console.log('Puma Suede:', await searchCommons('Puma Suede'));

  console.log('\n--- 3. Groceries: Basmati Rice ---');
  console.log('Tilda Basmati:', await searchOFF('Tilda'));
  console.log('Rice OpenFoodFacts:', await searchOFF('Basmati'));

  console.log('\n--- 4. Personal Care Toner ---');
  console.log('Nivea toner:', await searchOBF('Nivea toner'));
  console.log('Rose water toner:', await searchOBF('rose water toner'));

  console.log('\n--- 5. Stationery: Pens & Notebooks ---');
  console.log('Lamy Safari:', await searchCommons('Lamy Safari'));
  console.log('Clairefontaine:', await searchCommons('Clairefontaine notebook'));
  console.log('Rhodia pad:', await searchCommons('Rhodia pad'));
  console.log('Pelikan watercolor:', await searchCommons('Pelikan watercolor'));
  console.log('Pritt glue stick:', await searchCommons('Pritt glue stick'));
  console.log('UHU glue:', await searchCommons('UHU stick'));
  console.log('Stabilo point 88:', await searchCommons('Stabilo point 88'));
  console.log('Post-it notes:', await searchCommons('Post-it notes'));
  console.log('Sharpie markers:', await searchCommons('Sharpie'));
}

main().catch(console.error);
