import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = join(root, 'data/ideas_project_assets.json');
const write = process.argv.includes('--write');

const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
if (!Array.isArray(data)) throw new Error('Expected a JSON array of records.');

// Anonymous / Unknown variants -> [] (canonical empty array, same as no Creator).
const CLEAR = new Set([
  'Anonymous',
  'anonymous',
  'Unknown',
  'unknown',
  'Anonymous artist of the Kano school',
  'Anonymous artist of the Tosa school',
  'Multiple artists',
]);

// Explicit raw -> canonical mappings. Covers merged variants, attributions
// stripped to the bare name, multiple creators joined with '; ', and
// non-person strings kept unchanged (see FLAGGED below).
const MAP = new Map();
const merge = (canonical, raws) => raws.forEach((r) => MAP.set(r, canonical));
const put = (raw, canonical) => MAP.set(raw, canonical);

// --- Merged variants (one canonical per person) ---
merge('Hiroshige, Ando', [
  'Ando Hiroshige',
  'Ando Hiroshige (1797 - 1858)',
  'Hiroshige, Ando (1797-1858)',
  'Utagawa Hiroshige',
  'Utagawa Hiroshige (1797-1855)',
  'Utagawa (And??) Hiroshige',
  'Utagawa (Ando) Hiroshige (1797-1858)',
]);
merge('Hokusai, Katsushika', [
  'Katsushika HOKUSAI (1760-1849)',
  'Katsushika Hokusai 1760-1849',
  'Hokusai, Katsushiki',
  'Illustration in the style of Katsushika Hokusai (1760-1849)',
  'Hokusai',
]);
merge('Qi, Baishi', [
  "Ch'i Pai-shih (Qi Baishi)    (1863-1957)",
  "Ch'i Pai-shih (Qi Baishi) (1863-1957)",
  'Ch???i Pai-shih (Qi Baishi)    (1863-1957)',
  'Qi Baishi (1863-1957)',
  'Qi Baishi, 1863-1957',
]);
merge('Kunisada, Utagawa', [
  'Utagawa Kunisada (1786-1864)',
  'Utagawa Kunisada (Toyokuni III, 1786-1864)',
  'Kunisada Toyokuni III',
  'Kunisada Yoyokuni III',
  'Unidentified artist, possibly Utagawa Kunisada (1786-1864)',
]);
merge('Kuniyoshi, Utagawa', [
  'Utagawa Kuniyoshi',
  'Utagawa Kuniyoshi (1789-1861)',
  'Utagawa Kuniyoshi (1797-1861)',
]);
merge('Utagawa, Toyokuni I', [
  'Toyokuni I',
  'Utagawa Toyokuni I',
  'Utagawa TOYOKUNI I (1769-1825)',
]);
merge('Kunichika, Toyohara', [
  'Kunichika Toyohara',
  'Kunichika Toyohara (1835-1900)',
]);
merge('Tsukioka, Yoshitoshi', ['Yoshitoshi Tsukioka']);
merge('Kitagawa, Utamaro', ['Utamaro']);
merge('Saito, Kiyoshi', ['Saito Kiyoshi (1907-1999)']);
merge('Saito, Kiyoshi', [
  'Saito, Kiyoichi (1907-1997)',
  'Saito, Kyoshi [1907 - 1997]',
]);
merge('Takahashi, Rikio', ['Takahashi, Riko [1917-1999]']);
merge('Ren, Xun', ['Ren Zun, 1835-1893']);
merge('Inagaki, Nenjiro', ['Inagaki Nenjir? (1902-1963)']);
merge('Tani, Buncho', ['Tani Bunch?? (1763-1840)']);
merge('Eisen, Keisai', ['Keisei Eisen']);
merge('Hiroshige I', ['Hiroshiga I']);
merge('Kobayashi, Eijiro', ['Kobayashi Eijir?', 'Kobayashi Eijiro?']);

// --- Attributions / credits stripped to the bare person ---
merge('Ding, Yunpeng', ['Anonymous, previously attributed to Ding Yunpeng']);
put('after Tsubaki Chinzan (1801-1854)', 'Chinzan, Tsubaki');
put('attributed to Raku Sonyu', 'Raku, Sonyu');
put('attributed to Sesshu', 'Sesshu');
put('attrib. Wang Hui (1632-1717)', 'Wang, Hui');
put('attributed to Chen Hongshou, 1598-1652', 'Chen, Hongshou');
put('Illustrated by Tachibana Sekiho (active late 18th century)', 'Tachibana, Sekiho');
put('Designed by Carl F. Kupfer, and made by Chinese students at Chinkiang Institute.', 'Kupfer, Carl F.');
put('Photo by Hajime Miyatake.  Courtesy of Asahi Shimbun.', 'Miyatake, Hajime');
put('Photo by Army Marine Headquarters.  Courtesy of Keisuke Misonoo.', 'Misonoo, Keisuke');
put("Qian, Hui'an; Qian was active in Shanghai and skilled in painting figures and ladies; occasionally he did landscapes.  His artistic reputation is built upon commercial activity in Shanghai at the end of the Qing dynasty.  His paintings are collectable and", "Qian, Hui'an");
put('Jin Dui; Jin Dui is a woman painter whose style name is Xiangzhi.  Her parents, Jin Fengxiang and Mao Gu, were both painters and her artistic training was from her mother, Mao Gu. ', 'Jin, Dui');
put('Lady Tanchen (act. late 19th century)', 'Tanchen');
put('Chief Tonkaling', 'Tonkaling');

// --- Descriptive second segments dropped (bare name) ---
put('Qiu Chu (Tuling Neishi), Miss Qiu,  mid 16th century', 'Qiu, Chu');
put('Zhang Zao, The Lady Lang Fang', 'Zhang, Zao');
put('Xiaoyu, or the Lady Feng [?]', 'Xiaoyu');
put('Jinyu, called Shaofang', 'Jinyu');
put('Shusai, (Ryusai)', 'Shusai');

// --- Multiple creators -> '; ' joined, each 'Last, First' ---
put('Akutagawa, Hisashi and Jurata, Junko', 'Akutagawa, Hisashi; Jurata, Junko');
put('Bird, Kai and Sherman, Martin J.', 'Bird, Kai; Sherman, Martin J.');
put('Cao Zhibo, Ke Jiusi, Zhang Yu and Ni Can', 'Cao, Zhibo; Ke, Jiusi; Zhang, Yu; Ni, Can');
put('Huang Daozhou, Jiao Bingzhen', 'Huang, Daozhou; Jiao, Bingzhen');
put('Huang Wenmei and Wang Huanwen', 'Huang, Wenmei; Wang, Huanwen');
put('Gu Yun (1835-1896) and Zhang Xiong (1803-1886)', 'Gu, Yun; Zhang, Xiong');
put('Utagawa Kunisada (Toyokuni III, 1786-1864) and Utagawa Hiroshige 1797-1858)', 'Kunisada, Utagawa; Hiroshige, Ando');
put('Min Young-ki (1947 -  ), potter and Chun Sung-woo (1934 -   ), painter', 'Min, Young-ki; Chun, Sung-woo');
put('Luo Weidong, born 1963, Luo Weiguo, born 1964 and Luo Weibing, born 1972', 'Luo, Weidong; Luo, Weiguo; Luo, Weibing');
put('Wu Changhai and Wang Weizhen [?]', 'Wu, Changhai; Wang, Weizhen');
put('G.H. Burchett and W.H. Burchett', 'Burchett, G.H.; Burchett, W.H.');
put('Masashi daijo Tadahiro; Tsuda Sukehiro;  Masahiro', 'Tadahiro, Masashi daijo; Tsuda, Sukehiro; Masahiro');
put('Multiple artists including Ye Xiuchang and Wang Lanshen', 'Ye, Xiuchang; Wang, Lanshen');
put('Germaine Fuller and students', 'Fuller, Germaine');

// --- Non-person strings kept unchanged (reported under Flagged) ---
const FLAGGED = new Set([
  'Angkola or Toba Batak',
  'China Defence League',
  'Fitzhugh pattern',
  'Tosa School',
  'Surimono',
  'International Secretariat of the League Against Imperialism',
  'Photo courtesy of Chugoku Shimbun, the Chugoku newspaper',
  'Hiroshige I',
  'Hiroshige II',
  'Hiroshige III',
  '(a)_bun(?)',
]);
for (const v of FLAGGED) MAP.set(v, v);

// Comma-less names already in family-first order (East Asian): 'Wu Shouxian' -> 'Wu, Shouxian'.
// Checked against the fully date-stripped, case-normalized string.
const FAMILY_FIRST = new Set([
  'Arai Yoshimune', 'Bi Han', 'Chang Ting', 'Chang Xuchi', 'Chen Xi', 'Cheng Yunhuang',
  'Dai Xi', 'Ding Bing', 'Ding Fuzhi', 'Dong Hao', 'Fang Chao Ling', 'Fei Danxu',
  'Fei Yigeng', 'Feng Ji', 'Feng Yuxiang', 'Fu Baoshi', 'Fu Xiaoshi', 'Fujiwara Yu',
  'Fukazawa Yukio', "Gen'yo Shonin", 'Gong Bo', 'Gu Linshi', 'Gu Luo', 'Gu Yun',
  'Hagiwara Hideo', 'Hamada Shoji', 'Higashida Shigemasa', 'Hine Taizan',
  "Hiratsuka Un'ichi", 'Hishikawa Moronobu', 'Ho Weipu', 'Huang Ju', 'Inagaki Nenjiro',
  'Insho Domoto', 'Ippitsusai Buncho', 'Ipposai Yoshifuji', 'Ipposai Yoshitora',
  'Ito Wako', 'Jiao Bingzhen', 'Jin Dejian', 'Jin Dui', 'Jin Lan', 'Jin Xiaqi',
  'Kan?? Yoshinobu II', 'Kanamori Yoshio', 'Katsukawa Shuncho', 'Katsukawa Shunko',
  'Kawanishi Hide', 'Kawase Hasui', 'Kayashima Shuzan', 'Kikugawa Eizan', 'Kim Lim',
  'Kitaoji Rosanjin', 'Kitsugu Hajime', 'Koishi Shoho', 'Kuwagata Keisai', 'Li Keran',
  'Li Yunzhou', 'Li Zhi', 'Liu Deliu', 'Lu Bangzhan', 'Lu Zhi', 'Ma Xifan',
  'Matsubara Naoko', 'Mei Zhizhi', 'Miyagawa Shuntei', 'Mori Yoshitoshi', 'Muso Kokushi',
  'Ni Tian', 'Nie Ou', 'Nishijima Katsuyuki', 'Okada Beisanjin', 'Okada Koichi',
  'Ouchi Makoto', 'Park Young-sook', 'Pu Ju', 'Ren Xun', 'Ren Yu', 'Sakai Hoitsu',
  'Sekino Junichiro', 'Shen Quan', 'Shen Rong', 'Shen Yuebin', 'Shen Zhaohan',
  'Shiokawa Bunrin', 'Shirasuka Hiroshige', 'Shoda Koho', 'So Aiseki',
  'Sofu Teshigaraha', 'Soga Shokahu', 'Su Liuming', 'Sun Zhang', 'Takahashi Hiroaki',
  'Tang Yifen', 'Torii Kiyomitsu', 'Toshikata Mizuno', 'Toyoshige Toyokuni II',
  'Tsukioka Yoshitoshi', 'Utagawa Kuniteru', 'Utagawa Toyoharu', 'Utagawa Yoshiiku',
  'Uzumi Morikage', 'Wan Jixun', 'Wang Chi Chien', 'Wang Ming', 'Wang Qiyuan',
  'Wang Sirui', 'Wang Su', 'Wang Wanfang', 'Wang Yuan', 'Wu Changshi', 'Wu Guxiang',
  'Wu Shouxian', 'Wu Tao', 'Wu Tingkang', 'Wu Xizai', 'Xichai Yishi', 'Xu Fang',
  'Xu Guanhai', 'Xu Sangeng', 'Yamamoto Baiitsu', 'Yang Qixia', 'Yang Shengrong',
  'Yang Yisun', 'Yang Zhao', 'Yao Yuanzhi', 'Yashima Gakutei', 'Ye Yanlan', 'Ye Zhi',
  'Yi Nianzeng', 'Yu Ho', 'Yu Jianhua', 'Yun Bing', 'Yuan Tingzhan', 'Zhai Yunsheng',
  'Zhang Baoci', 'Zhang Daqian', 'Zhang Pan', 'Zhang Peidun', 'Zhang Ruocheng',
  'Hung Liu', 'Eisen Keisai', 'Kitagawa Utamaro', 'Kobayashi Eijiro', 'Yoshida Toshi',
  'Zhao Tong', 'Zheng Shifang', 'Zheng Xian', 'Zhou Li', 'Zhou Xian', 'Zhou Yong',
  'Zhu Chengshou', 'Zhu Liangcai', 'Zhu Qizhan', 'Zhu Shilin', 'Zhu Yiliang', 'Zhu Yun',
]);

// Comma-less Western-order (given-first) names: flip last token to front.
// Checked against the fully date-stripped, case-normalized string.
const WESTERN_FLIP = new Set([
  'Paul Jacoulet', 'John Williams', "Pierre Charles L'Enfant", 'D. Mori',
  'Seiji Suzuki', 'Sadao Watanabe', 'Kiyoshi Saito', 'Masaji Yoshida',
  'Mayumi Oda', 'Kaoru Kawano', 'Tomoe Yokoi', 'Ginko Adachi', 'Yo Iwashita',
  'Utamaro Kitagawa',
]);

const unhandled = new Set();
const ROMAN = new Set(['I', 'II', 'III', 'IV', 'V']);

function stripDates(v) {
  let s = v.replace(/\s+/g, ' ').trim();
  s = s.replace(/\[[^\]]*\]/g, ' ');
  s = s.replace(/\([^)]*\)/g, ' ');
  s = s.replace(/\s*\([^)]*$/, '');
  s = s.replace(/,\s*(?:b\.?|born|died|act\.?|fl\.)\b[^,;]*$/i, '');
  s = s.replace(/\s+(?:b\.?|born)\s+\d{3,4}\s*$/, '');
  s = s.replace(/,\s*\d{3,4}(?:\s*-\s*\d{0,4})?\s*$/, '');
  s = s.replace(/\s+\d{3,4}\s*-\s*\d{2,4}\s*$/, '');
  s = s.replace(/\s+\d{3,4}\s*-\s*$/, '');
  s = s.replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/\s+;/g, ';').trim();
  s = s.replace(/[,;]+$/, '').trim();
  while (s.endsWith('?')) s = s.slice(0, -1).trim();
  if (/[A-Za-z]{2,}\.$/.test(s)) s = s.slice(0, -1);
  // Title-case all-caps tokens (except roman numerals): HOKUSAI -> Hokusai
  s = s.replace(/\b[A-Z]{2,}\b/g, (t) => (ROMAN.has(t) ? t : t[0] + t.slice(1).toLowerCase()));
  return s.trim();
}

function generic(raw) {
  const v = stripDates(String(raw));
  if (!v) return '';
  if (v.includes(';')) {
    const parts = v.split(';').map((p) => p.trim()).filter(Boolean);
    const ok = parts.every((p) => {
      if (!p.includes(',')) return !p.includes(' ');
      const seg = p.split(',').map((s) => s.trim()).filter(Boolean);
      return seg.length === 2;
    });
    if (ok) return parts.map((p) => (p.includes(',') ? p.split(',').map((s) => s.trim()).join(', ') : p)).join('; ');
    unhandled.add(raw);
    return v;
  }
  if (/\band\b/i.test(v)) {
    unhandled.add(raw);
    return v;
  }
  if (v.includes(',')) {
    const parts = v.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length !== 2) {
      unhandled.add(raw);
      return v;
    }
    return `${parts[0]}, ${parts[1]}`;
  }
  const tokens = v.split(' ');
  if (tokens.length === 1) return v;
  if (FAMILY_FIRST.has(v)) return `${tokens[0]}, ${tokens.slice(1).join(' ')}`;
  if (WESTERN_FLIP.has(v)) return `${tokens[tokens.length - 1]}, ${tokens.slice(0, -1).join(' ')}`;
  unhandled.add(raw);
  return v;
}

// Returns Creator as string[]: ''/CLEAR -> [], MAP/generic canonical
// strings split on '; ' into one item per creator. Already-array values
// pass through item-wise so the script is idempotent in either state.
function normalize(value) {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => (typeof item === 'string' ? item.split(';') : []))
      .map((s) => s.trim())
      .filter((s) => s !== '' && !CLEAR.has(s));
  }
  const raw = typeof value === 'string' ? value : '';
  if (CLEAR.has(raw)) return [];
  const canonical = MAP.has(raw) ? MAP.get(raw) : generic(raw);
  if (!canonical) return [];
  return canonical.split(';').map((s) => s.trim()).filter(Boolean);
}

const normalized = data.map((entry) => normalize(entry.Creator));

const errors = [];
const changes = new Map();
const flagged = new Map();
const beforeTerms = new Map();
const afterTerms = new Map();
const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
let changed = 0;
let cleared = 0;
let assignmentsAfter = 0;
const splits = [];

normalized.forEach((term, i) => {
  const entry = data[i];
  const id = entry.id ?? `(index ${i})`;
  const original = entry.Creator;

  bump(beforeTerms, JSON.stringify(original ?? ''));
  if (term.length === 0) bump(afterTerms, '(empty)');
  term.forEach((t) => bump(afterTerms, t));
  assignmentsAfter += term.length;

  term.forEach((t) => {
    if (FLAGGED.has(t)) bump(flagged, t);
  });
  if (typeof original === 'string' && CLEAR.has(original)) cleared++;
  if (term.length > 1) splits.push({ id, from: original, to: term });

  if (JSON.stringify(term) !== JSON.stringify(original)) {
    changed++;
    const key = JSON.stringify(original);
    if (!changes.has(key)) changes.set(key, { from: original, to: term, count: 0, ids: [] });
    const change = changes.get(key);
    change.count++;
    if (change.ids.length < 3) change.ids.push(id);
  }

  const seen = new Set();
  term.forEach((item) => {
    if (typeof item !== 'string' || item !== item.trim() || item === '') errors.push(`id ${id}: bad item ${JSON.stringify(item)}`);
    if (typeof item === 'string') {
      if (/  /.test(item)) errors.push(`id ${id}: double space in "${item}"`);
      if (/\d/.test(item)) errors.push(`id ${id}: digit/date remains in "${item}"`);
      if (/;/.test(item)) errors.push(`id ${id}: semicolon remains inside item "${item}"`);
      if (/\bborn\b|\bact\.|\battributed\b|^after\s/i.test(item)) errors.push(`id ${id}: attribution/date wording remains in "${item}"`);
      if (item !== '' && /(^|[,;]\s*)$/.test(item)) errors.push(`id ${id}: dangling separator in "${item}"`);
      const key = item.toLowerCase();
      if (seen.has(key)) errors.push(`id ${id}: duplicate item "${item}"`);
      seen.add(key);
    }
  });

  const { Creator: _orig, ...restOriginal } = entry;
  const { Creator: _next, ...restNormalized } = { ...entry, Creator: term };
  if (JSON.stringify(restOriginal) !== JSON.stringify(restNormalized)) {
    errors.push(`id ${id}: fields other than Creator changed`);
  }
});

for (const raw of unhandled) errors.push(`unhandled Creator value (add to MAP/FAMILY_FIRST/WESTERN_FLIP): ${JSON.stringify(raw)}`);

const sortedChanges = [...changes.values()].sort((a, b) => b.count - a.count || JSON.stringify(a.from).localeCompare(JSON.stringify(b.from)));
const sortedFlagged = [...flagged.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

console.log(`Mode: ${write ? 'WRITE' : 'DRY-RUN (pass --write to apply)'}`);
console.log(`Records: ${data.length}`);
console.log(`Changed: ${changed}`);
console.log(`Distinct before: ${beforeTerms.size} after: ${afterTerms.size}`);
console.log(`Cleared to [] (Anonymous/Unknown): ${cleared}`);
console.log(`Empty [] after: ${normalized.filter((t) => t.length === 0).length}`);
console.log(`Creator assignments after: ${assignmentsAfter}`);
console.log(`Multi-creator records after: ${splits.length}`);
console.log('\nFlagged (kept unchanged):');
for (const [t, c] of sortedFlagged) console.log(`  ${c}\t${JSON.stringify(t)}`);
console.log('\nSplit into multiple items:');
for (const s of splits) console.log(`  id ${s.id}: ${JSON.stringify(s.from)} -> ${JSON.stringify(s.to)}`);
console.log('\nChanges (value -> canonical):');
for (const c of sortedChanges) {
  console.log(`  ${c.count}\t${JSON.stringify(c.from)} -> ${JSON.stringify(c.to)}  (e.g. id ${c.ids.join(', ')})`);
}

if (errors.length) {
  console.error(`\nVALIDATION ERRORS (${errors.length}):`);
  for (const e of errors.slice(0, 80)) console.error(`  ${e}`);
  process.exit(1);
}
console.log('\nValidation: OK');

if (write) {
  data.forEach((entry, i) => {
    entry.Creator = normalized[i];
  });
  writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
  console.log(`Wrote ${dataPath}`);
}
