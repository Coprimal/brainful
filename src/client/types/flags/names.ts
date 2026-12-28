import { useMemo } from "preact/hooks";
import type { LocaleText } from "../../../core/level.ts";
import { useLanguage } from "../../i18n.ts";
import { isLocale } from "../../locales.ts";

// The countries' names, short and as people say them, written by hand in
// English and Vietnamese; the browser has them in every other language. Loaded
// with the board only. The codes are those of core `flags-countries.ts`.

const TABLE = `
ad|Andorra|Andorra
ae|United Arab Emirates|UAE
af|Afghanistan|Afghanistan
ag|Antigua and Barbuda|Antigua và Barbuda
al|Albania|Albania
am|Armenia|Armenia
ao|Angola|Angola
ar|Argentina|Argentina
at|Austria|Áo
au|Australia|Úc
az|Azerbaijan|Azerbaijan
ba|Bosnia and Herzegovina|Bosnia và Herzegovina
bb|Barbados|Barbados
bd|Bangladesh|Bangladesh
be|Belgium|Bỉ
bf|Burkina Faso|Burkina Faso
bg|Bulgaria|Bulgaria
bh|Bahrain|Bahrain
bi|Burundi|Burundi
bj|Benin|Benin
bn|Brunei|Brunei
bo|Bolivia|Bolivia
br|Brazil|Brazil
bs|Bahamas|Bahamas
bt|Bhutan|Bhutan
bw|Botswana|Botswana
by|Belarus|Belarus
bz|Belize|Belize
ca|Canada|Canada
cd|DR Congo|CHDC Congo
cf|Central African Republic|Cộng hòa Trung Phi
cg|Republic of the Congo|Cộng hòa Congo
ch|Switzerland|Thụy Sĩ
ci|Ivory Coast|Bờ Biển Ngà
cl|Chile|Chile
cm|Cameroon|Cameroon
cn|China|Trung Quốc
co|Colombia|Colombia
cr|Costa Rica|Costa Rica
cu|Cuba|Cuba
cv|Cape Verde|Cabo Verde
cy|Cyprus|Síp
cz|Czechia|Séc
de|Germany|Đức
dj|Djibouti|Djibouti
dk|Denmark|Đan Mạch
dm|Dominica|Dominica
do|Dominican Republic|Cộng hòa Dominicana
dz|Algeria|Algeria
ec|Ecuador|Ecuador
ee|Estonia|Estonia
eg|Egypt|Ai Cập
er|Eritrea|Eritrea
es|Spain|Tây Ban Nha
et|Ethiopia|Ethiopia
fi|Finland|Phần Lan
fj|Fiji|Fiji
fm|Micronesia|Micronesia
fr|France|Pháp
ga|Gabon|Gabon
gb|United Kingdom|Vương quốc Anh
gd|Grenada|Grenada
ge|Georgia|Gruzia
gh|Ghana|Ghana
gm|Gambia|Gambia
gn|Guinea|Guinea
gq|Equatorial Guinea|Guinea Xích Đạo
gr|Greece|Hy Lạp
gt|Guatemala|Guatemala
gw|Guinea-Bissau|Guinea-Bissau
gy|Guyana|Guyana
hn|Honduras|Honduras
hr|Croatia|Croatia
ht|Haiti|Haiti
hu|Hungary|Hungary
id|Indonesia|Indonesia
ie|Ireland|Ireland
il|Israel|Israel
in|India|Ấn Độ
iq|Iraq|Iraq
ir|Iran|Iran
is|Iceland|Iceland
it|Italy|Ý
jm|Jamaica|Jamaica
jo|Jordan|Jordan
jp|Japan|Nhật Bản
ke|Kenya|Kenya
kg|Kyrgyzstan|Kyrgyzstan
kh|Cambodia|Campuchia
ki|Kiribati|Kiribati
km|Comoros|Comoros
kn|Saint Kitts and Nevis|Saint Kitts và Nevis
kp|North Korea|Triều Tiên
kr|South Korea|Hàn Quốc
kw|Kuwait|Kuwait
kz|Kazakhstan|Kazakhstan
la|Laos|Lào
lb|Lebanon|Li Băng
lc|Saint Lucia|Saint Lucia
li|Liechtenstein|Liechtenstein
lk|Sri Lanka|Sri Lanka
lr|Liberia|Liberia
ls|Lesotho|Lesotho
lt|Lithuania|Litva
lu|Luxembourg|Luxembourg
lv|Latvia|Latvia
ly|Libya|Libya
ma|Morocco|Ma Rốc
mc|Monaco|Monaco
md|Moldova|Moldova
me|Montenegro|Montenegro
mg|Madagascar|Madagascar
mh|Marshall Islands|Quần đảo Marshall
mk|North Macedonia|Bắc Macedonia
ml|Mali|Mali
mm|Myanmar|Myanmar
mn|Mongolia|Mông Cổ
mr|Mauritania|Mauritania
mt|Malta|Malta
mu|Mauritius|Mauritius
mv|Maldives|Maldives
mw|Malawi|Malawi
mx|Mexico|Mexico
my|Malaysia|Malaysia
mz|Mozambique|Mozambique
na|Namibia|Namibia
ne|Niger|Niger
ng|Nigeria|Nigeria
ni|Nicaragua|Nicaragua
nl|Netherlands|Hà Lan
no|Norway|Na Uy
np|Nepal|Nepal
nr|Nauru|Nauru
nz|New Zealand|New Zealand
om|Oman|Oman
pa|Panama|Panama
pe|Peru|Peru
pg|Papua New Guinea|Papua New Guinea
ph|Philippines|Philippines
pk|Pakistan|Pakistan
pl|Poland|Ba Lan
ps|Palestine|Palestine
pt|Portugal|Bồ Đào Nha
pw|Palau|Palau
py|Paraguay|Paraguay
qa|Qatar|Qatar
ro|Romania|Romania
rs|Serbia|Serbia
ru|Russia|Nga
rw|Rwanda|Rwanda
sa|Saudi Arabia|Ả Rập Xê Út
sb|Solomon Islands|Quần đảo Solomon
sc|Seychelles|Seychelles
sd|Sudan|Sudan
se|Sweden|Thụy Điển
sg|Singapore|Singapore
si|Slovenia|Slovenia
sk|Slovakia|Slovakia
sl|Sierra Leone|Sierra Leone
sm|San Marino|San Marino
sn|Senegal|Senegal
so|Somalia|Somalia
sr|Suriname|Suriname
ss|South Sudan|Nam Sudan
st|São Tomé and Príncipe|São Tomé và Príncipe
sv|El Salvador|El Salvador
sy|Syria|Syria
sz|Eswatini|Eswatini
td|Chad|Chad
tg|Togo|Togo
th|Thailand|Thái Lan
tj|Tajikistan|Tajikistan
tl|Timor-Leste|Đông Timor
tm|Turkmenistan|Turkmenistan
tn|Tunisia|Tunisia
to|Tonga|Tonga
tr|Turkey|Thổ Nhĩ Kỳ
tt|Trinidad and Tobago|Trinidad và Tobago
tv|Tuvalu|Tuvalu
tz|Tanzania|Tanzania
ua|Ukraine|Ukraine
ug|Uganda|Uganda
us|United States|Mỹ
uy|Uruguay|Uruguay
uz|Uzbekistan|Uzbekistan
va|Vatican City|Vatican
vc|Saint Vincent and the Grenadines|Saint Vincent và Grenadines
ve|Venezuela|Venezuela
vn|Vietnam|Việt Nam
vu|Vanuatu|Vanuatu
ws|Samoa|Samoa
ye|Yemen|Yemen
za|South Africa|Nam Phi
zm|Zambia|Zambia
zw|Zimbabwe|Zimbabwe
`;

export const NAMES: ReadonlyMap<string, LocaleText> = new Map(
  TABLE.trim()
    .split("\n")
    .map((row) => {
      const [code = "", en = "", vi = ""] = row.split("|");
      return [code, { en, vi }];
    }),
);

/** What a country is called in the page's language, by its code. */
export function useNames(): (code: string) => string {
  const language = useLanguage();
  return useMemo(() => {
    if (isLocale(language))
      return (code) => NAMES.get(code)?.[language] ?? code;
    const type = "region";
    const names = new Intl.DisplayNames(language, { type });
    // Of Palestine only the short name says the same as ours. The short names
    // of a few others are letters ("US").
    const short = new Intl.DisplayNames(language, { type, style: "short" });
    return (code) =>
      (code === "ps" ? short : names).of(code.toUpperCase()) ?? code;
  }, [language]);
}
