const fold = (s) => (/[^\x00-\x7f]/.test(s) ? s.replace(/[łøđıæœßəŁØĐÆŒ]/g, (c) => ({ ł: "l", Ł: "l", ø: "o", Ø: "o", đ: "d", Đ: "d", ı: "i", æ: "ae", Æ: "ae", œ: "oe", Œ: "oe", ß: "ss", ə: "a" })[c]).normalize("NFD").replace(/[\u0300-\u036f]/g, "") : s).toLowerCase();
const SHORT = { st: "saint", ste: "sainte", mt: "mount", ft: "fort" };
export const plain = (s) => fold(s).replace(/['’‘ʻʼ`.]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\b(?:ste?|mt|ft)\b/g, (w) => SHORT[w]);
export const part = (s) => plain(s.split(",")[0]).slice(0, 2).padEnd(2, "_").replace(/[^a-z]/g, "_");

const STATES = "al alabama,ak alaska,az arizona,ar arkansas,ca california,co colorado,ct connecticut,de delaware,dc district of columbia,fl florida,ga georgia,hi hawaii,id idaho,il illinois,in indiana,ia iowa,ks kansas,ky kentucky,la louisiana,me maine,md maryland,ma massachusetts,mi michigan,mn minnesota,ms mississippi,mo missouri,mt montana,ne nebraska,nv nevada,nh new hampshire,nj new jersey,nm new mexico,ny new york,nc north carolina,nd north dakota,oh ohio,ok oklahoma,or oregon,pa pennsylvania,ri rhode island,sc south carolina,sd south dakota,tn tennessee,tx texas,ut utah,vt vermont,va virginia,wa washington,wv west virginia,wi wisconsin,wy wyoming,bc british columbia,ab alberta,on ontario,qc quebec,ns nova scotia,mb manitoba,sk saskatchewan,nb new brunswick,nl newfoundland and labrador";
const CODE = new Map(STATES.split(",").map((s) => [s.slice(3), s.slice(0, 2)]));
const LAND = { US: "usa america", GB: "uk britain", AE: "uae", KR: "korea", CZ: "czech republic", NL: "holland", TR: "turkey", CI: "ivory coast" };

const SPOTS = `Bali;ID;-8.45;115.2
Lombok;ID;-8.58;116.35
Gili Trawangan;ID;-8.35;116.04
Komodo;ID;-8.55;119.45
Santorini;GR;36.416;25.432
Mykonos;GR;37.446;25.329
Crete;GR;35.24;24.9
Corfu;GR;39.624;19.922
Rhodes;GR;36.3;28.1
Zakynthos;GR;37.787;20.9
Milos;GR;36.744;24.427
Ibiza;ES;38.98;1.43
Mallorca;ES;39.62;2.98
Menorca;ES;39.95;4.05
Tenerife;ES;28.29;-16.63
Gran Canaria;ES;27.96;-15.6
Lanzarote;ES;29.04;-13.63
Madeira;PT;32.75;-16.96
Azores;PT;37.78;-25.5
Algarve;PT;37.1;-8.2
Sicily;IT;37.6;14.1
Sardinia;IT;40.1;9.05
Capri;IT;40.55;14.233
Amalfi Coast;IT;40.63;14.6
Cinque Terre;IT;44.127;9.71
Lake Como;IT;46.0;9.257
Lake Garda;IT;45.65;10.68
Dolomites;IT;46.41;11.84
Corsica;FR;42.15;9.1
Hallstatt;AT;47.562;13.649
Plitvice Lakes;HR;44.88;15.616
Isle of Skye;GB;57.27;-6.22
Lake District;GB;54.46;-3.09
Stonehenge;GB;51.179;-1.826
Cappadocia;TR;38.643;34.829
Petra;JO;30.329;35.444
Wadi Rum;JO;29.576;35.42
Machu Picchu;PE;-13.163;-72.545
Galapagos Islands;EC;-0.63;-90.36
Easter Island;CL;-27.113;-109.35
Patagonia;AR;-49.33;-72.89
Iguazu Falls;AR;-25.695;-54.437
Torres del Paine;CL;-51.0;-73.09
Phuket;TH;7.89;98.36
Koh Samui;TH;9.512;100.013
Koh Phangan;TH;9.74;100.03
Koh Tao;TH;10.097;99.84
Koh Phi Phi;TH;7.74;98.777
Krabi;TH;8.07;98.91
Halong Bay;VN;20.91;107.18
Phu Quoc;VN;10.23;103.97
Angkor Wat;KH;13.412;103.867
Boracay;PH;11.967;121.925
El Nido;PH;11.195;119.4
Siargao;PH;9.86;126.05
Palawan;PH;9.83;118.73
Cebu;PH;10.316;123.89
Langkawi;MY;6.35;99.8
Borneo;MY;5.3;117.0
Maldives;MV;4.175;73.509
Mount Fuji;JP;35.361;138.727
Okinawa;JP;26.5;127.94
Hokkaido;JP;43.2;142.8
Naoshima;JP;34.46;133.995
Jeju;KR;33.38;126.55
Great Barrier Reef;AU;-18.29;147.7
Uluru;AU;-25.344;131.036
Tasmania;AU;-42.0;146.6
Great Ocean Road;AU;-38.66;143.1
Milford Sound;NZ;-44.67;167.926
Bora Bora;PF;-16.5;-151.74
Moorea;PF;-17.54;-149.83
Fiji;FJ;-17.8;177.95
Zanzibar;TZ;-6.16;39.2
Serengeti;TZ;-2.33;34.83
Mount Kilimanjaro;TZ;-3.067;37.355
Masai Mara;KE;-1.49;35.14
Kruger National Park;ZA;-24.0;31.5
Victoria Falls;ZW;-17.924;25.857
Niagara Falls;CA;43.09;-79.07
Lake Louise;CA;51.417;-116.217
Jasper National Park;CA;52.87;-117.95
Lake Tahoe;US;39.09;-120.03;California
Yosemite;US;37.745;-119.593;California
Joshua Tree;US;33.88;-115.9;California
Death Valley;US;36.5;-117.08;California
Big Sur;US;36.27;-121.807;California
Napa Valley;US;38.5;-122.4;California
Sequoia National Park;US;36.49;-118.57;California
Catalina Island;US;33.387;-118.416;California
Grand Canyon;US;36.06;-112.11;Arizona
Monument Valley;US;36.998;-110.098;Arizona
Zion National Park;US;37.298;-113.026;Utah
Bryce Canyon;US;37.593;-112.187;Utah
Arches National Park;US;38.733;-109.592;Utah
Yellowstone;US;44.6;-110.5;Wyoming
Grand Teton;US;43.79;-110.68;Wyoming
Jackson Hole;US;43.48;-110.76;Wyoming
Glacier National Park;US;48.7;-113.8;Montana
Rocky Mountain National Park;US;40.34;-105.68;Colorado
Mount Rushmore;US;43.879;-103.459;South Dakota
Mount Rainier;US;46.853;-121.76;Washington
Olympic National Park;US;47.8;-123.6;Washington
Denali;US;63.07;-151.0;Alaska
The Hamptons;US;40.93;-72.3;New York
Cape Cod;US;41.67;-70.3;Massachusetts
Marthas Vineyard;US;41.39;-70.64;Massachusetts
Nantucket;US;41.283;-70.1;Massachusetts
Acadia National Park;US;44.34;-68.27;Maine
Great Smoky Mountains;US;35.61;-83.49;Tennessee
Everglades;US;25.4;-80.9;Florida
Florida Keys;US;24.72;-81.05;Florida
Maui;US;20.8;-156.33;Hawaii
Oahu;US;21.47;-157.98;Hawaii
Kauai;US;22.05;-159.53;Hawaii
Big Island;US;19.6;-155.52;Hawaii
Riviera Maya;MX;20.63;-87.07
Cozumel;MX;20.43;-86.92
Cabo San Lucas;MX;22.89;-109.916
Chichen Itza;MX;20.684;-88.568
Aruba;AW;12.52;-69.98
Curacao;CW;12.17;-68.98
Turks and Caicos;TC;21.79;-72.2
Punta Cana;DO;18.56;-68.37
Saint Barts;BL;17.9;-62.83`;
const NICK = { nyc: "New York City;US", ny: "New York City;US", "new york": "New York City;US", manhattan: "Manhattan;US", sf: "San Francisco;US", "san fran": "San Francisco;US", la: "Los Angeles;US", vegas: "Las Vegas;US", philly: "Philadelphia;US", nola: "New Orleans;US", dc: "Washington;US", "washington dc": "Washington;US", slc: "Salt Lake City;US", firenze: "Florence;IT", venezia: "Venice;IT", napoli: "Naples;IT", cdmx: "Mexico City;MX", hcmc: "Ho Chi Minh City;VN", bkk: "Bangkok;TH", kl: "Kuala Lumpur;MY", "cabo": "Cabo San Lucas;MX", "gili t": "Gili Trawangan;ID" };

export function placeSearch(db) {
  const lands = new Intl.DisplayNames(["en"], { type: "region" }), groups = new Map(), list = [], other = [], byName = new Map();
  const group = (cc, a) => {
    const k = `${cc};${a}`;
    if (!groups.has(k)) {
      const country = lands.of(cc) || cc, area = plain(a);
      groups.set(k, { a, country, words: ` ${area} ${CODE.get(area) || ""} ${plain(country)} ${cc.toLowerCase()} ${LAND[cc] || ""}` });
    }
    return groups.get(k);
  };
  const add = (name, g, cc, lat, lon, pop) => {
    const q = { name, g, p: [lon, lat], key: plain(name), size: Math.log10(pop + 10) }, k = `${name};${cc}`, had = byName.get(k);
    list.push(q);
    if (!had || had.size < q.size) byName.set(k, q);
  };
  for (const c of db.c) add(c[0], group(c[2], db.a[c[1]] || ""), c[2], c[3], c[4], c[5] > 0 ? c[5] * 1000 : 0);
  for (const s of SPOTS.split("\n")) {
    const [name, cc, lat, lon, a = ""] = s.split(";");
    add(name, group(cc, a), cc, +lat, +lon, 2e6);
  }
  const region = ({ name, g }) => [g.a !== name && g.a !== g.country && g.a, g.country !== name && g.country].filter(Boolean).join(", ");
  return {
    more(text) {
      const [towns, names] = text.replace(/\r/g, "").split("\n\n");
      let g, cc;
      for (const l of towns.split("\n")) {
        if (!l) continue;
        const x = l.split(";");
        if (l[0] === "#") g = group((cc = x[0].slice(1)), x[1]);
        else add(x[0], g, cc, +x[1], +x[2], x[3] * 100);
      }
      for (const l of names.split("\n")) {
        const [key, name, land] = l.split(";"), q = byName.get(`${name};${land}`);
        if (q) other.push({ key, q });
      }
    },
    search(text) {
      const [first, ...rest] = text.split(","), head = plain(first), tail = plain(rest.join(" ")).split(" ").filter(Boolean);
      if (head.length < 2) return [];
      const words = head.split(" "), splits = tail.length ? [] : words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1)]);
      const inside = (g, t) => t.every((w) => g.words.includes(" " + w));
      const best = new Map(), put = (q, score) => score > (best.get(q) ?? -1e9) && best.set(q, score), nick = byName.get(NICK[head]);
      if (nick && inside(nick.g, tail)) put(nick, 20);
      for (const q of list) {
        if (q.key.startsWith(head)) {
          if (inside(q.g, tail)) put(q, q.size + (q.key === head ? 3 : 0));
        } else if (head.length > 3 && q.key.includes(" " + head) && inside(q.g, tail)) put(q, q.size - 2.5);
        for (const [h, t] of splits) if (q.key === h && inside(q.g, t)) put(q, q.size + 3);
      }
      for (const { key, q } of other) if (key.startsWith(head) && head.length >= key.length * 0.6 && inside(q.g, tail)) put(q, q.size + (key === head ? 0 : -1.5));
      const out = [];
      for (const [q] of [...best].sort((a, b) => b[1] - a[1])) {
        const r = { name: q.name, region: region(q), country: q.g.country, p: q.p };
        if (!out.some((o) => o.name === r.name && (o.region === r.region || Math.hypot(o.p[0] - r.p[0], o.p[1] - r.p[1]) < 0.3))) out.push(r);
        if (out.length === 6) break;
      }
      return out;
    },
  };
}
