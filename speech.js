// Turns Finnish speech into a putting log command. Returns null when the sentence isn't clearly a command.
const NUMBERS = (() => {
  const m = {};
  const add = (n, s) => s.split(' ').forEach(w => m[w] = n);
  add(0, 'nolla nollasta'); add(1, 'yksi yks ykkönen yhdestä'); add(2, 'kaksi kaks kakkonen kahdesta');
  add(3, 'kolme kolmonen kolmesta'); add(4, 'neljä nelonen neljästä'); add(5, 'viisi viis viitonen viidestä');
  add(6, 'kuusi kuus kutonen kuudesta'); add(7, 'seitsemän seittemän seiska seitsemästä'); add(8, 'kahdeksan kaheksan kasi kahdeksasta');
  add(9, 'yhdeksän yheksän ysi yhdeksästä'); add(10, 'kymmenen kymppi kymmenestä');
  ['yksi', 'kaksi', 'kolme', 'neljä', 'viisi', 'kuusi', 'seitsemän', 'kahdeksan', 'yhdeksän'].forEach((w, i) => m[w + 'toista'] = 11 + i);
  ['yhdestä', 'kahdesta', 'kolmesta', 'neljästä', 'viidestä', 'kuudesta', 'seitsemästä', 'kahdeksasta', 'yhdeksästä'].forEach((w, i) => m[w + 'toista'] = 11 + i);
  ['yks', 'kaks', 'kol', 'nel', 'viis', 'kuus', 'seittemän', 'kaheksan', 'yheksän'].forEach((w, i) => m[w + 'toista'] = 11 + i);
  add(20, 'kaksikymmentä kakskyt kahdestakymmenestä');
  return m;
})();

function parseSpeech(text) {
  const s = String(text).toLowerCase().replace(/[.,!?]/g, ' ').replace(/(\d+)\s*:\s*st[aä]/g, '$1:stä').replace(/\//g, ' kautta ').replace(/\s+/g, ' ').trim();
  if (/^(kumoa|peru|peruuta)( viimeisin| viimeinen)?$/.test(s)) return { k: 'undo' };
  if (/^(on )?(tyyni|tyyntä)$/.test(s)) return { k: 'wind', v: 0 };
  let m = s.match(/^tuuli (?:on )?(\S+)$/);
  if (m) {
    const v = [/^(tyyni|heikko|kevyt|nolla|yksi|1)$/, /^(kohtalainen|keskikova|kaksi|2)$/, /^(kova|voimakas|kolme|3)$/].findIndex(r => r.test(m[1]));
    return v < 0 ? null : { k: 'wind', v };
  }
  const toNumber = w => /^\d+(:stä)?$/.test(w) ? parseInt(w, 10) : NUMBERS[w];
  m = s.match(/^etäisyys (?:on )?(\d+|\S+?)(?: ?m| metri| metriä)?$/) || s.match(/^(\d+|\S+) ?(?:m|metri|metriä|metristä)$/);
  if (m) { const v = toNumber(m[1]); return v >= 1 && v <= 20 ? { k: 'distance', v } : null; }
  if (/^(kaikki|täydet|täysi)( meni| sisään| koriin)*$/.test(s)) return { k: 'hits', v: 'all' };
  if (/^ei (yhtään|mitään|yksikään)( mennyt| sisään| koriin)*$/.test(s)) return { k: 'hits', v: 0 };
  const words = s.split(' ').filter(w => !/^(meni|sisään|sisällä|osui|osumaa|osuma|puttia|putti|koriin|korissa)$/.test(w));
  // "7 kautta 10", "seitsemän kymmenestä" and "kymmenestä seitsemän" name the series size. The size alone, or two loose numbers,
  // is unclear: it isn't a result, and a less likely guess of the recognizer mustn't be used instead.
  const isSize = w => /(stä|(?<!toi)sta|st[aä]toista)$/.test(w);
  if (words.length === 3 && words[1] === 'kautta') words.splice(1, 1);
  else if (words.length === 2 && isSize(words[0]) && !isSize(words[1])) words.reverse();
  else if (words.length === 2 ? !isSize(words[1]) : isSize(words[0])) return words.every(w => w === 'kautta' || toNumber(w) !== undefined) ? { k: 'unclear' } : null;
  const l = words.map(toNumber);
  if (!l.length || l.length > 2 || l.some(x => x === undefined)) return null;
  if (l.length === 2) return l[1] >= 1 && l[1] <= 20 && l[0] <= l[1] ? { k: 'hits', v: l[0], n: l[1] } : null;
  return { k: 'hits', v: l[0] };
}
