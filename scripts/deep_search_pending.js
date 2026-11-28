const fs = require('fs');

const USER_AGENT = 'CartoraCatalogBot/1.0 (https://cartora.local; dev@cartora.local)';

const pendingList = [
  { id: 'prod-watches', brand: 'Fossil', name: 'Fossil Neutra Chronograph Amber Glass Watch' },
  { id: 'prod-elec-noise-smartwatch', brand: 'Noise', name: 'Noise ColorFit Pulse 2 Max Smartwatch' },
  { id: 'prod-elec-hp-pendrive', brand: 'HP', name: 'HP v236w 64GB USB 2.0 Metal Pen Drive' },
  { id: 'prod-elec-fireboltt-ninja', brand: 'Fire-Boltt', name: 'Fire-Boltt Ninja Call Pro Plus 1.83-inch Bluetooth Calling Watch' },
  { id: 'prod-elec-zebronics-combo', brand: 'Zebronics', name: 'Zebronics Zeb-Transformer Gaming Keyboard & Mouse Combo' },
  { id: 'prod-elec-portronics-cable', brand: 'Portronics', name: 'Portronics Konnect L 1.2M Fast Charging Lightning Cable' },
  { id: 'prod-elec-sony-xb100', brand: 'Sony', name: 'Sony SRS-XB100 Wireless Ultra-Portable Speaker' },
  { id: 'prod-fash-titan-neo', brand: 'Titan', name: 'Titan Neo Workwear Quartz Analog Watch for Men' },
  { id: 'prod-fash-fastrack-watch', brand: 'Fastrack', name: 'Fastrack Casual Analog Watch for Men' },
  { id: 'prod-fash-casio-vintage', brand: 'Casio', name: 'Casio Vintage Digital Stainless Steel Watch A168WA' },
  { id: 'prod-fash-skechers-gowalk', brand: 'Skechers', name: 'Skechers GO WALK 6 Slip-On Walking Shoes' },
  { id: 'prod-fash-lenskart-sunglass', brand: 'Lenskart', name: 'Vincent Chase Polarized Clubmaster Sunglasses' },
  { id: 'prod-groc-1', brand: 'Daawat', name: 'Daawat Rozana Gold Basmati Rice 5kg' },
  { id: 'prod-groc-22', brand: 'MDH', name: 'MDH Chunky Chat Masala 100g' },
  { id: 'prod-groc-25', brand: 'Epigamia', name: 'Epigamia Greek Yogurt Natural High Protein 400g' },
  { id: 'prod-care-8', brand: "L'Oréal", name: "L'Oréal Professionnel Absolut Repair Hair Mask 250g" },
  { id: 'prod-care-13', brand: 'Kama Ayurveda', name: 'Kama Ayurveda Pure Rose Water Facial Toner 200ml' },
  { id: 'prod-care-22', brand: 'Bombay Shaving Co', name: 'Bombay Shaving Company 6-in-1 Precision Grooming Kit' },
  { id: 'prod-stat-2', brand: 'Classmate', name: 'Classmate Pulse 6-Subject Spiral Bound Notebook 300 Pages' },
  { id: 'prod-stat-3', brand: 'Pilot', name: 'Pilot V7 Hi-Tecpoint 0.7mm Liquid Ink Roller Pen Pack of 3' },
  { id: 'prod-stat-4', brand: 'Faber-Castell', name: 'Faber-Castell Triangular Colour Pencils 24 Shades' },
  { id: 'prod-stat-7', brand: 'Camlin', name: 'Camlin Kokuyo Artist Water Colour Cakes 24 Shades' },
  { id: 'prod-stat-8', brand: 'Brustro', name: 'Brustro Artists Mixed Media Sketchbook A4 250gsm' },
  { id: 'prod-stat-9', brand: 'Luxor', name: 'Luxor Microliter Fine Tip Highlighters Pack of 5 Pastel Shades' },
  { id: 'prod-stat-10', brand: 'Kangaro', name: 'Kangaro Heavy Duty Paper Stapler HP-45 with Pins' },
  { id: 'prod-stat-11', brand: 'Cello', name: 'Cello Gripper Ballpoint Pens 0.7mm Blue Pack of 25' },
  { id: 'prod-stat-18', brand: 'Fevikwik', name: 'Fevikwik Instant Adhesive Gel 3g Pack of 5' },
  { id: 'prod-stat-19', brand: 'Paperkraft', name: 'Paperkraft Expressions Leatherette Hardbound Journal 192 Pages' },
  { id: 'prod-stat-20', brand: 'Nataraj', name: 'Nataraj 621 Bold Pencils Box of 50' },
  { id: 'prod-stat-22', brand: 'Faber-Castell', name: 'Faber-Castell Connector Pen Marker Set 25 Shades' },
  { id: 'prod-stat-23', brand: 'Oddy', name: 'Oddy Multipurpose Self-Adhesive Label Sheets A4 100 Sheets' },
  { id: 'prod-stat-24', brand: 'Kokuyo', name: 'Kokuyo Campus Twin-Ring Dot Grid Notebook B5 50 Sheets' },
  { id: 'prod-stat-25', brand: 'Luxor', name: 'Luxor Whiteboard Markers Bullet Tip Assorted Pack of 4' }
];

async function searchCommons(q) {
  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=3&gsrsearch=${encodeURIComponent(q)}&prop=imageinfo&iiprop=url|extmetadata|mime&format=json`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const data = await res.json();
    if (!data.query || !data.query.pages) return [];
    return Object.values(data.query.pages).map(p => ({
      title: p.title,
      url: p.imageinfo?.[0]?.url,
      descUrl: p.imageinfo?.[0]?.descriptionurl,
      license: p.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value || 'CC BY-SA 4.0'
    }));
  } catch (e) {
    return [];
  }
}

async function searchOFF(q) {
  try {
    const url = `https://in.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=3`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.products || []).filter(p => p.image_front_url || p.image_url).map(p => ({
      name: p.product_name,
      brands: p.brands,
      url: p.image_front_url || p.image_url,
      sourceUrl: `https://in.openfoodfacts.org/product/${p.code}`,
      license: 'ODbL / Open Food Facts'
    }));
  } catch (e) {
    return [];
  }
}

async function searchOBF(q) {
  try {
    const url = `https://in.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=3`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.products || []).filter(p => p.image_front_url || p.image_url).map(p => ({
      name: p.product_name,
      brands: p.brands,
      url: p.image_front_url || p.image_url,
      sourceUrl: `https://in.openbeautyfacts.org/product/${p.code}`,
      license: 'ODbL / Open Beauty Facts'
    }));
  } catch (e) {
    return [];
  }
}

async function main() {
  const results = {};
  for (const item of pendingList) {
    let matches = [];
    if (item.id.includes('groc')) {
      matches = await searchOFF(item.brand);
      if (matches.length === 0) matches = await searchOFF(item.name);
    } else if (item.id.includes('care')) {
      matches = await searchOBF(item.brand);
      if (matches.length === 0) matches = await searchOBF(item.name);
    }

    if (matches.length === 0) {
      matches = await searchCommons(`\"${item.brand}\" ${item.name.split(' ').slice(1, 3).join(' ')}`);
      if (matches.length === 0) {
        matches = await searchCommons(`\"${item.brand}\"`);
      }
    }

    results[item.id] = {
      item,
      matches: matches.slice(0, 2)
    };
    console.log(`${item.id} (${item.brand}): ${matches.length} matches`);
  }

  fs.writeFileSync('scripts/detailed_search_results.json', JSON.stringify(results, null, 2));
  console.log('Saved to scripts/detailed_search_results.json');
}

main().catch(console.error);
