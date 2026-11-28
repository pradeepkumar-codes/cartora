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

async function checkBarcode(code) {
  const url = `https://world.openfoodfacts.org/api/v0/product/${code}.json`;
  const data = await fetchJson(url);
  if (data && data.status === 1 && data.product) {
    const p = data.product;
    return {
      name: p.product_name,
      brands: p.brands,
      image: p.image_front_url || p.image_url,
      code
    };
  }
  return null;
}

async function searchCommons(q) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=5&gsrsearch=${encodeURIComponent(q)}&prop=imageinfo&iiprop=url|extmetadata|mime&format=json`;
  const data = await fetchJson(url);
  if (!data || !data.query || !data.query.pages) return [];
  return Object.values(data.query.pages).map(p => ({
    title: p.title,
    url: p.imageinfo?.[0]?.url,
    descUrl: p.imageinfo?.[0]?.descriptionurl,
    license: p.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value
  }));
}

async function run() {
  console.log('=== Checking Barcodes ===');
  console.log('Daawat (8901537000177):', await checkBarcode('8901537000177'));
  console.log('MDH (8902167000045):', await checkBarcode('8902167000045'));

  console.log('\n=== Searching Casio Watch on Commons ===');
  console.log(await searchCommons('Casio A168W'));
  console.log(await searchCommons('Casio A158'));
  console.log(await searchCommons('Casio F-91W'));

  console.log('\n=== Searching Faber-Castell on Commons ===');
  console.log(await searchCommons('Faber-Castell pencils'));
  console.log(await searchCommons('Faber-Castell Polychromos'));
  console.log(await searchCommons('Faber-Castell Grip'));

  console.log('\n=== Searching Pilot Pen on Commons ===');
  console.log(await searchCommons('Pilot Hi-Tecpoint V5'));
  console.log(await searchCommons('Pilot G2'));

  console.log('\n=== Searching Kokuyo Campus on Commons ===');
  console.log(await searchCommons('Kokuyo Campus'));

  console.log('\n=== Searching Sony SRS-XB on Commons ===');
  console.log(await searchCommons('Sony SRS-XB'));

  console.log('\n=== Searching Fastrack and Titan on Commons ===');
  console.log(await searchCommons('File:Watch fastrack.jpg'));
  console.log(await searchCommons('File:TITAN watch.jpg'));
}

run().catch(console.error);
