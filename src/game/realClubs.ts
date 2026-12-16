import { CREST_SHAPE_BY_ID, GLYPH_EMBLEM } from './emblems';
import type { Badge, BadgeLayer, BadgePattern, BadgeShape, Kit, KitPattern, NationId } from './types';

// Look-alike clubs: each line stands for a real club of the nation, so a fan
// recognises it at once. Names are near-real (Manchester Unity, Royal Madrid,
// Inter Milano): close to the real name or built from its nickname, but never
// the official name itself. Kits use the real colours, and crests are generic
// shapes with a pattern and symbol in the spirit of the real badge, never a copy.
//
// Lists run from the biggest club down. New careers hand them out from the top
// division down, so the big names start in the top flight; clubs beyond the
// end of a list are made up as before.
//
// Line format: Name | Town | main colour | second colour | kit design | crest symbol | short name
// Colours are hex codes or one of the letters in COLOURS. Empty fields take the defaults:
// a plain kit, a symbol picked from the name, and the town (or the name) as the short name.
// LOOKS below gives the best-known clubs their away kit and a closer crest.

const COLOURS: Record<string, string> = {
  R: '#d71920', // red
  W: '#ffffff', // white
  K: '#111111', // black
  B: '#0055a4', // blue
  N: '#0b1f4b', // navy
  S: '#6cabdd', // sky blue
  G: '#00843d', // green
  Y: '#ffd100', // yellow
  O: '#f58220', // orange
  M: '#7a1e2b', // maroon / claret
  P: '#5b2b83', // purple
  A: '#8c8c8c', // grey
};

export interface RealClub {
  name: string;
  town: string;
  short: string;
  /** Home kit; its design (stripes, hoops...) is the line's pattern field. */
  kit: Kit;
  away: Kit;
  badge: Badge;
}

const LISTS: Record<NationId, string> = {
  ENG: `
Manchester Citizens|Manchester|S|W||⚓|Man Citizens
Highbury Gunners|London|#ef0107|W|band|♜|Highbury
Liverpool Reds|Liverpool|#c8102e|W||✦|Liverpool
Chelsea Blues|London|#034694|W||♛|Chelsea
Manchester Unity|Manchester|#da291c|W||♆|Man Unity
Tottenham Lilywhites|London|W|N||⚑|Tottenham
Newcastle Magpies|Newcastle|K|W|stripes|♜|Newcastle
Aston Villans|Birmingham|#670e36|#95bfe5||♛|Aston
Brighton Albion|Brighton|B|W|stripes|✦|Brighton
West Ham Irons|London|#7a263a|#1bb1e7||⚒|West Ham
Everton Toffees|Liverpool|#003399|W||♜|Everton
Nottingham Foresters|Nottingham|#dd0000|W||♣|Nottingham
Crystal Eagles|London|#1b458f|#c4122e|stripes|✦|Crystal Eagles
Bournemouth Cherries|Bournemouth|R|K|stripes|✦|Bournemouth
Wolverhampton Wolves|Wolverhampton|#fdb913|K||★|Wolves
Brentford Bees|London|#e30613|W|stripes|⬢|Brentford
Fulham Cottagers|London|W|K||❖|Fulham
Leicester Foxes|Leicester|#003090|#fdbe11||✦|Leicester
Leeds Unity|Leeds|W|#1d428a||❀|Leeds
Sunderland Lads|Sunderland|#eb172b|W|stripes|♜|Sunderland
Ipswich Townies|Ipswich|#0033a0|W||♞|Ipswich
Southampton Saints|Southampton|#d71920|W|stripes|✚|Southampton
Burnley Clarets|Burnley|#6c1d45|#99d6ea||⚑|Burnley
Sheffield Unity|Sheffield|#ee2737|W|stripes|⚔|Sheff Unity
Sheffield Owls|Sheffield|#1e4b9e|W|stripes|☀|Sheff Owls
Middlesbrough Boro|Middlesbrough|#e11b22|W||♛|Boro
Norwich Canaries|Norwich|#fff200|#00a650||✦|Norwich
West Brom Baggies|West Bromwich|#122f67|W|stripes|✦|West Brom
Watford Hornets|Watford|#fbee23|#ed2127||♞|Watford
Coventry Sky Blues|Coventry|#59cbe8|W||♞|Coventry
Stoke Potters|Stoke|#e03a3e|W|stripes|⚙|Stoke
Hull Tigers|Hull|#f5a12d|K|stripes|✦|Hull
Derby Rams|Derby|W|K||✦|Derby
Queens Park Hoops|London|#1d5ba4|W|hoops|★|QP Hoops
Bristol Robins|Bristol|#e21a23|W||♜|Bristol Robins
Blackburn Rangers|Blackburn|#009ee0|W|halves|❀|Blackburn
Millwall Lions|London|#001d5e|W||♛|Millwall
Preston North|Preston|W|#0a1c4b||✚|Preston
Swansea Swans|Swansea|W|K||✦|Swansea
Cardiff Bluebirds|Cardiff|#0070b5|W||✦|Cardiff
Portsmouth Pompey|Portsmouth|#001489|W||☾|Pompey
Plymouth Pilgrims|Plymouth|#00573f|W||⚓|Plymouth
Luton Hatters|Luton|#f78f1e|#002d62||✦|Luton
Birmingham Blues|Birmingham|#0033a0|W||✦|Birmingham
Oxford Unity|Oxford|#fbe122|#002147||♞|Oxford
Charlton Addicks|London|#d4021d|W||⚔|Charlton
Wrexham Dragons|Wrexham|#d71a21|W||♛|Wrexham
Bolton Trotters|Bolton|W|#263c7e||✦|Bolton
Barnsley Tykes|Barnsley|R|W||✦|Barnsley
Huddersfield Terriers|Huddersfield|#0e63ad|W|stripes|✦|Huddersfield
Wigan Latics|Wigan|#1d59af|W|stripes|✦|Wigan
Rotherham Millers|Rotherham|#e31b23|W||✦|Rotherham
Reading Royals|Reading|#004494|W|hoops|✦|Reading
Peterborough Posh|Peterborough|#0066b3|W||✦|Peterborough
Bristol Pirates|Bristol|#1a3a8c|W|quarters|✦|Pirates
Lincoln Imps|Lincoln|#e21e26|W|stripes|✦|Lincoln
Stockport Hatters|Stockport|#1d4f91|W||✦|Stockport
Mansfield Stags|Mansfield|#f5a12d|#1e3b8b||✦|Mansfield
Blackpool Seasiders|Blackpool|#f68712|W||✦|Blackpool
Leyton O's|London|#c70101|W||✦|Leyton
Northampton Cobblers|Northampton|#8b1b3f|W||✦|Northampton
Exeter Grecians|Exeter|#d21f26|W|stripes|✦|Exeter
Cambridge U's|Cambridge|#f6a01a|K||✦|Cambridge
Burton Brewers|Burton|#fde100|K||✦|Burton
Shrewsbury Shrews|Shrewsbury|#0066b3|#f5d100||✦|Shrewsbury
Wycombe Chairboys|Wycombe|#1e3e8c|#87ceeb|quarters|✦|Wycombe
Crawley Reds|Crawley|#d2232a|W||✦|Crawley
Port Valiants|Stoke|W|K||✦|Port Valiants
Doncaster Donny|Doncaster|#e21e26|W|hoops|✦|Doncaster
Gillingham Gills|Gillingham|#0a50a1|W||✦|Gillingham
Notts Magpies|Nottingham|K|W|stripes|✦|Notts
MK Whites|Milton Keynes|W|K||✦|MK Whites
`,
  ESP: `
Royal Madrid|Madrid|W|#febe10||♛|Royal Madrid
CF Barcelona|Barcelona|#a50044|#004d98|stripes|✚|Barcelona
Madrid Atlético|Madrid|#cb3524|W|stripes|♣|Atlético
Atlético Bilbao|Bilbao|#ee2523|W|stripes|✚|Bilbao
Royal Sociedad|San Sebastián|#0067b1|W|stripes|♛|Sociedad
Villarreal Submarines|Villarreal|#ffe667|#005187||✦|Villarreal
Royal Betis|Sevilla|#00954c|W|stripes|♛|Betis
Sevilla CF|Sevilla|W|#d71920||✦|Sevilla
Valencia FC|Valencia|W|K||✦|Valencia
Girona CF|Girona|#cd2534|W|stripes|✦|Girona
Celtic Vigo|Vigo|#8ac3ee|W||✚|Vigo
Pamplona Rojillos|Pamplona|#d91a21|#0a346f||✦|Pamplona
Royal Mallorca|Palma|#e20613|K||♛|Mallorca
Rayo Vallecas|Madrid|W|#e53027|sash|⚡|Vallecas
Getafe FC|Getafe|#005999|W||✦|Getafe
Barcelona Español|Barcelona|#007fc8|W|stripes|✦|Español
Deportivo Álava|Vitoria|#0761af|W|stripes|✦|Álava
Las Palmas UD|Las Palmas|#ffe400|#0055a4||☀|Las Palmas
Levante FC|Valencia|#004d98|#b4053f|stripes|✦|Levante
Royal Valladolid|Valladolid|#921b88|W|stripes|✦|Valladolid
Elche FC|Elche|W|#05642c|band|✦|Elche
Royal Oviedo|Oviedo|#0056a3|W||♛|Oviedo
Leganés Pepineros|Leganés|W|#0055a4|stripes|✦|Leganés
Sporting Gijón|Gijón|#e21e26|W|stripes|✦|Gijón
Racing Cántabro|Santander|W|#00843d||✦|Santander
Royal Zaragoza|Zaragoza|W|#0033a0||♛|Zaragoza
Deportivo Coruña|A Coruña|W|#0067b1|stripes|✦|Coruña
Málaga FC|Málaga|#5fa8dc|W|stripes|✦|Málaga
Granada FC|Granada|#c8102e|W|hoops|✦|Granada
Cádiz FC|Cádiz|#ffe500|#0033a0||✦|Cádiz
Almería UD|Almería|#e30613|W|stripes|✦|Almería
Tenerife CD|Tenerife|W|#003da5||✦|Tenerife
Eibar Armeros|Eibar|#7c1d2e|#003a70|stripes|⚔|Eibar
Huesca SD|Huesca|#003c8f|#a6192e|stripes|✦|Huesca
Mirandés CD|Miranda de Ebro|#cf0a2c|K||✦|Miranda
Albacete Manchego|Albacete|W|K||✦|Albacete
Burgos FC|Burgos|W|K|stripes|♜|Burgos
Castellón FC|Castellón|W|K|stripes|✦|Castellón
Córdoba FC|Córdoba|W|#00843d|stripes|✦|Córdoba
Cartagena CF|Cartagena|K|W|stripes|✦|Cartagena
Racing Ferrolano|Ferrol|#006633|W||⚓|Ferrol
Sabadell Arlequinats|Sabadell|#0055a4|W|quarters|✦|Sabadell
Alicante Hércules|Alicante|#003da5|W|stripes|✦|Alicante
Recre Huelva|Huelva|#003da5|W|stripes|✦|Huelva
`,
  GER: `
FC Bavaria München|München|#dc052d|W||❖|Bavaria
BV Dortmund|Dortmund|#fde100|K||⬢|Dortmund
Leverkusen 04|Leverkusen|#e32221|K||✚|Leverkusen
Rasensport Leipzig|Leipzig|#dd0741|W||★|Leipzig
VfR Stuttgart|Stuttgart|W|#e32219|band|♞|Stuttgart
Eintracht Frankfort|Frankfurt|#e1000f|K||✦|Frankfurt
Borussia Niederrhein|Mönchengladbach|W|#00a651|band|✦|Gladbach
VfB Wolfsburg|Wolfsburg|#65b32e|W||♜|Wolfsburg
FC Freiburg|Freiburg|#e30613|K||✦|Freiburg
Weser Bremen|Bremen|#1d9053|W||❖|Bremen
Union Köpenick|Berlin|#eb1923|W||✦|Köpenick
Herta Berlin|Berlin|#005ca9|W|stripes|⚑|Berlin
Mainz Nullfünfer|Mainz|#c3141e|W||✦|Mainz
TSV Hoffenheim|Sinsheim|#1c63b7|W||✦|Hoffenheim
FV Augsburg|Augsburg|#ba3733|#46714d||✦|Augsburg
FC Cologne|Köln|#ed1c24|W||✦|Köln
Hamburger FC|Hamburg|#0a3f86|W||❖|Hamburg
St. Pauli Kiez|Hamburg|#5b3a29|W||★|St. Pauli
SV Heidenheim|Heidenheim|#e30613|#003b79||✦|Heidenheim
VfB Bochum|Bochum|#005ba4|W||✦|Bochum
Schalke Knappen|Gelsenkirchen|#004d9d|W||✦|Schalke
Darmstadt Lilien|Darmstadt|#004e9e|W||⚜|Darmstadt
Fortune Düsseldorf|Düsseldorf|#da251d|W||✦|Düsseldorf
Hannover Roten|Hannover|#c8102e|K||✦|Hannover
Kaiserslautern Teufel|Kaiserslautern|#c8102e|W||✦|Lautern
Club Nürnberg|Nürnberg|#aa1124|K||✦|Nürnberg
Karlsruher FC|Karlsruhe|#00468c|W||✦|Karlsruhe
SV Paderborn|Paderborn|#005ca9|K||✦|Paderborn
FC Elbe Magdeburg|Magdeburg|#00539f|W||✦|Magdeburg
Kleeblatt Fürth|Fürth|#007a33|W||♣|Fürth
FC Elversberg|Elversberg|K|W||✦|Elversberg
Löwen Braunschweig|Braunschweig|#ffe500|#004b9d||♛|Braunschweig
Prussia Münster|Münster|#00845b|K||✦|Münster
Holsten Kiel|Kiel|#00539f|W||⚓|Kiel
Arminius Bielefeld|Bielefeld|#005ca9|K||✦|Bielefeld
Dynamo Elbflorenz|Dresden|#ffdd00|K||✦|Dresden
SV Ulm|Ulm|K|W||✦|Ulm
Jahnsport Regensburg|Regensburg|#d20515|W||✚|Regensburg
Sechzig München|München|#0069b4|W||♛|München 60
Hanse Rostock|Rostock|#00519e|W||⚓|Rostock
Alemannen Aachen|Aachen|#ffed00|K||✦|Aachen
Meidericher Duisburg|Duisburg|#004b9d|W|hoops|✦|Duisburg
`,
  ITA: `
Inter Milano|Milano|#0068a8|K|stripes|✦|Inter Milano
AC Milano|Milano|#fb090b|K|stripes|✚|Milano
Juvenes Torino|Torino|K|W|stripes|★|Juvenes
AC Napoli|Napoli|#12a0d7|W||✦|Napoli
Dea Bergamo|Bergamo|#1e71b8|K|stripes|✦|Bergamo
AC Roma|Roma|#8e1f2f|#f0bc42||♞|Roma
Latium Roma|Roma|#87d8f7|W||✦|Latium
AC Fiorenza|Firenze|#482e92|W||⚜|Fiorenza
Bologna AC|Bologna|#1a2f48|#a21c26|stripes|✦|Bologna
Toro Granata|Torino|#8a1e03|W||♞|Toro
Como Lariana|Como|#1c3a6b|W||✦|Como
Udine Calcio|Udine|W|K|stripes|✦|Udine
Genua CFC|Genova|#a51a2e|#002147|halves|✚|Genua
Samp Genova|Genova|#1b5497|W|hoops|✦|Samp
Cagliari Isolani|Cagliari|#a6192e|#002350|halves|✦|Cagliari
AS Lecce|Lecce|#ffe000|#d40a1c|stripes|✦|Lecce
AC Parma|Parma|W|K|cross|✚|Parma
Ellas Verona|Verona|#003b7a|#ffd500||✦|Verona
Empoli AC|Empoli|#00579c|W||✦|Empoli
AC Sassuolo|Sassuolo|#00a752|K|stripes|✦|Sassuolo
US Palermo|Palermo|#f5b5c8|K||✦|Palermo
AC Venezia|Venezia|K|#f26522||♛|Venezia
Cremona US|Cremona|A|#c8102e|stripes|✦|Cremona
Monza Brianza|Monza|#e30613|W|halves|✦|Monza
Pisa AC|Pisa|K|#0068a8|stripes|✚|Pisa
AC Spezia|La Spezia|W|K||⚓|La Spezia
AS Bari|Bari|W|#e30613||✦|Bari
Brescia AC|Brescia|#004b9d|W|chevron|✦|Brescia
US Salerno|Salerno|#7a1e2b|W||✦|Salerno
Frosinone FC|Frosinone|#ffd700|#0033a0||✦|Frosinone
US Catanzaro|Catanzaro|#ffd100|#c8102e|halves|✦|Catanzaro
AC Modena|Modena|#ffd800|#004b9d||✦|Modena
Reggiana Granata|Reggio Emilia|#8b1a1a|W||✦|Reggio
AC Cesena|Cesena|W|K||✦|Cesena
AC Padova|Padova|W|#c8102e||✚|Padova
Carrara Calcio|Carrara|#ffd100|#004b9d|stripes|✦|Carrara
Alto Adige FC|Bolzano|#e30613|W||✦|Bolzano
Stabia Vespe|Castellammare|#ffd100|#0033a0||✦|Stabia
AC Mantova|Mantova|W|#e30613|sash|✦|Mantova
US Avellino|Avellino|#00843d|W||♞|Avellino
Terni Calcio|Terni|#e30613|#00843d|stripes|✦|Terni
Trieste Calcio|Trieste|#e30613|W||⚔|Trieste
AC Perugia|Perugia|#c8102e|W||✦|Perugia
AS Catania|Catania|#e30613|#0033a0|stripes|✦|Catania
AC Vicenza|Vicenza|#e30613|W|stripes|✦|Vicenza
Pescara Delfino|Pescara|W|#3aa6dd|stripes|✦|Pescara
`,
  FRA: `
Paris Germain|Paris|#004170|#da291c|band|⚜|Paris Germain
Olympia Marseille|Marseille|W|#2faee0||★|Marseille
FC Monaco|Monaco|#e7172b|W|sash|♛|Monaco
Lille Dogues|Lille|#e01e13|#20325f||✦|Lille
Olympia Lyon|Lyon|W|#da0812||♞|Lyon
Gym Nice|Nice|#e30613|K|stripes|✦|Nice
Racing Artois|Lens|#ffe000|#e30613|halves|✦|Lens
Stade Rennes|Rennes|#e13327|K||✚|Rennes
Racing Alsace|Strasbourg|#009fe3|W||✚|Strasbourg
Stade Brest|Brest|#e30613|W||⚓|Brest
Toulouse Violets|Toulouse|#5b2b83|W||✚|Toulouse
Nantes Canaris|Nantes|#fcd405|#00843d||✦|Nantes
Stade Reims|Reims|#e30613|W||✦|Reims
Montpellier Paillade|Montpellier|#002b5c|#f58220||✦|Montpellier
AS Auxerre|Auxerre|W|#0055a4||✦|Auxerre
SC Anjou|Angers|K|W|stripes|✦|Angers
Havre AC|Le Havre|#87ceeb|#002b5c|halves|⚓|Le Havre
Saint-Étienne Verts|Saint-Étienne|#00a650|W||✦|St-Étienne
Lorient Merlus|Lorient|#f58220|K||⚓|Lorient
Metz Grenats|Metz|#7a1e2b|W||✚|Metz
Girondais Bordeaux|Bordeaux|#002b5c|W|chevron|⚓|Bordeaux
Paris AC|Paris|#9cc3e5|#1d2e5a||✦|Paris AC
Malherbe Caen|Caen|#002b5c|#e30613|stripes|✦|Caen
Guingamp Avant|Guingamp|#e30613|K||✦|Guingamp
Troyes AC|Troyes|#004494|W||✦|Troyes
Clermont Auvergne|Clermont|#be1622|#002b5c||✦|Clermont
Ajaccio AC|Ajaccio|#e30613|W||✦|Ajaccio
Bastia SC|Bastia|#003da5|W||✦|Bastia
Sochaux Lionceaux|Sochaux|#ffd100|#003da5||♞|Sochaux
Grenoble 38|Grenoble|#003da5|W||✦|Grenoble
Amiens AC|Amiens|W|K||✦|Amiens
Stade Laval|Laval|#f58220|K||✦|Laval
Dunkerque Marins|Dunkerque|#004494|W||⚓|Dunkerque
Pau Béarn|Pau|#ffd100|#003da5||✦|Pau
Rodez Aveyron|Rodez|#e30613|#ffd100|halves|✦|Rodez
Annecy Lac|Annecy|#e30613|W||✦|Annecy
Valenciennes Athlétic|Valenciennes|#e30613|W||✦|Valenciennes
Nancy Lorraine|Nancy|#e30613|W||✚|Nancy
Étoile Rouge Saint-Ouen|Paris|#00843d|W||★|Saint-Ouen
Le Mans Sarthe|Le Mans|#e30613|#ffd100||✦|Le Mans
`,
  NED: `
PVS Eindhoven|Eindhoven|#ed1c24|W|stripes|✦|Eindhoven
Ajacieden Amsterdam|Amsterdam|W|#d2122e|band|✦|Amsterdam
Feijenoord Rotterdam|Rotterdam|#e30613|W|halves|✦|Feijenoord
Alkmaar Zaanstreek|Alkmaar|#db0021|W||✦|Alkmaar
Twente Tukkers|Enschede|#e30613|W||♞|Twente
Utrecht Domstad|Utrecht|#e30613|W||✦|Utrecht
Heerenveen Friezen|Heerenveen|#0055a4|W|stripes|♥|Heerenveen
Nijmegen Eendracht|Nijmegen|#e30613|#00843d|halves|✦|Nijmegen
Go Forward Eagles|Deventer|#ffd100|#e30613|halves|✦|Deventer
Spartaan Rotterdam|Rotterdam|#e30613|W|stripes|✦|Spangen
Groningen Trots|Groningen|#00843d|W||✦|Groningen
Fortune Sittard|Sittard|#ffd100|#00843d||✦|Sittard
Herakles Almelo|Almelo|K|W|stripes|✦|Almelo
PEK Zwolle|Zwolle|#0055a4|W||✦|Zwolle
Willem III Tilburg|Tilburg|#e30613|#0055a4|stripes|✦|Willem III
Excelsius Rotterdam|Rotterdam|#e30613|K|stripes|✦|Kralingen
NAK Breda|Breda|#ffd100|K||✦|Breda
Telestar Velsen|Velsen|W|#0055a4||★|Velsen
Vitessa Arnhem|Arnhem|#ffd100|K|stripes|✦|Arnhem
Volendam Vissers|Volendam|#f58220|W||✦|Volendam
Roda Kerkrade|Kerkrade|#ffd100|K||✦|Kerkrade
Kambuur Leeuwarden|Leeuwarden|#ffd100|#0055a4|halves|✦|Leeuwarden
ADO Hofstad|Den Haag|#00843d|#ffd100|halves|✦|Den Haag
Bossche FC|Den Bosch|#0055a4|W||✦|Den Bosch
Graafschap Superboeren|Doetinchem|#0055a4|W|stripes|✦|Doetinchem
Dordrecht 90|Dordrecht|#e30613|W||✦|Dordrecht
Emmen Drenthe|Emmen|#e30613|W||✦|Emmen
VVV Venloos|Venlo|#ffd100|K||✦|Venlo
Helmond Sportief|Helmond|#f58220|K||✦|Helmond
Almere Stad|Almere|#e30613|K||✦|Almere
MVV Mestreech|Maastricht|#e30613|W||★|Maastricht
EVV Eindhoven|Eindhoven|#0055a4|W|stripes|✦|EHV Blauw
Oss Toppers|Oss|#e30613|W||✦|Oss
RKS Waalwijk|Waalwijk|#ffd100|#0055a4||✦|Waalwijk
Haarlemse FC|Haarlem|#e30613|W||✦|Haarlem
Katwijk Kuststad|Katwijk|#0055a4|W||✦|Katwijk
IJsselmeer Vogels|Spakenburg|#e30613|W||✦|Spakenburg
Apeldoorn GO|Apeldoorn|#00843d|W||✦|Apeldoorn
`,
  POR: `
Benfiquista Lisboa|Lisboa|#e30613|W||✦|Benfiquista
Porto Dragões|Porto|#003893|W|stripes|✦|Porto
Sporting Lisboa|Lisboa|#00843d|W|hoops|♛|Sporting
Braga Arsenalistas|Braga|#e30613|W||♜|Braga
Conquistadores Guimarães|Guimarães|W|K||♜|Guimarães
Famalicão FC|Famalicão|#003da5|W||✦|Famalicão
Gil Vicentino|Barcelos|#e30613|#003da5||✦|Barcelos
Ave Rio FC|Vila do Conde|#00843d|W|stripes|✦|Vila do Conde
Moreira Cónegos|Moreira de Cónegos|#00843d|W||✦|Moreira
Estoril Praiano|Estoril|#ffd100|#003da5|stripes|✦|Estoril
Casapiano Lisboa|Lisboa|K|W||✦|Casa Pia
Arouca Lobos|Arouca|#ffd100|#003da5||✦|Arouca
Clara Açores|Ponta Delgada|#e30613|W||✦|Açores
Madeira Nacional|Funchal|K|W|stripes|✦|Madeira
Estrela Amadora|Amadora|#e30613|#00843d|stripes|★|Amadora
Boa Vista Porto|Porto|K|W|quarters|✦|Boa Vista
Desportivo Aves|Vila das Aves|#e30613|W||✦|Vila das Aves
Tondela Auriverdes|Tondela|#00843d|#ffd100|stripes|✦|Tondela
Alverca Ribatejo|Alverca|#e30613|W||✦|Alverca
Maritimista Funchal|Funchal|#00843d|#e30613|stripes|✦|Funchal
Chaves Flavienses|Chaves|#003da5|#7a1e2b|stripes|✦|Chaves
Académico Coimbra|Coimbra|K|W||✦|Coimbra
Vizela Termas|Vizela|#003da5|W||✦|Vizela
Portimão Alvinegros|Portimão|K|W|stripes|✦|Portimão
Faro Leões|Faro|W|K||✦|Faro
Leixonenses Matosinhos|Matosinhos|#e30613|W|stripes|✦|Matosinhos
Penafiel Rubros|Penafiel|#e30613|K||✦|Penafiel
Feira Fogaceiros|Santa Maria da Feira|#003da5|W||✦|Feira
Belém Lisboa|Lisboa|#003da5|W||✚|Restelo
Pacenses Ferreira|Paços de Ferreira|#ffd100|#00843d||✦|Paços
Oliveira Azeméis|Oliveira de Azeméis|K|W|stripes|✦|Oliveira
Torres Vedrense|Torres Vedras|#003da5|W||✦|Torres Vedras
Unidos Leiria|Leiria|K|W||✦|Leiria
Varzinistas Póvoa|Póvoa de Varzim|K|W|stripes|⚓|Póvoa
Vitória Sadinos|Setúbal|#00843d|W|stripes|✦|Setúbal
Olhão Cubistas|Olhão|#e30613|K||✦|Olhão
Beiramar Aveiro|Aveiro|#ffd100|K|stripes|✦|Aveiro
`,
  BEL: `
Club Bruges|Brugge|#0055a4|K|stripes|✦|Brugge
Sporting Anderlecht|Brussel|#4f2683|W||✦|Anderlecht
Unie Sint-Gillis|Brussel|#ffd100|#0055a4||✦|Saint-Gilles
Racing Genk|Genk|#0055a4|W||✦|Genk
Royal Antwerpen|Antwerpen|#e30613|W||✦|Antwerpen
Gent Buffalo's|Gent|#0055a4|W||✦|Gent
Standaard Luik|Liège|#e30613|W||✦|Liège
Malinois Mechelen|Mechelen|#ffd100|#e30613|stripes|✦|Mechelen
Circle Brugge|Brugge|#00843d|K|stripes|✦|Circle
Westerlo Kemphanen|Westerlo|#ffd100|#0055a4||✦|Westerlo
Leuven Oud-Heverlee|Leuven|W|#00843d||✦|Leuven
Charleroi Zèbres|Charleroi|K|W|stripes|✦|Charleroi
Sint-Truiden Kanaries|Sint-Truiden|#ffd100|#0055a4||✦|Sint-Truiden
Dender Leeuwen|Denderleeuw|#e30613|K||✦|Denderleeuw
Essevee Waregem|Waregem|#e30613|#00843d|halves|✦|Waregem
La Louvière Loups|La Louvière|#00843d|W||✦|La Louvière
Kortrijk Kerels|Kortrijk|#e30613|W||✦|Kortrijk
Beerschotters|Antwerpen|#4f2683|W||✦|Kiel
Eupen Pandas|Eupen|K|W||✦|Eupen
Lommel Limburgers|Lommel|#00843d|W||✦|Lommel
Lokeren Tricolores|Lokeren|W|K||✦|Lokeren
Beveren Waasland|Beveren|#ffd100|#0055a4||✦|Beveren
Lierse Pallieters|Lier|#ffd100|K||✦|Lier
RWD Molenbeke|Brussel|#e30613|W||✦|Molenbeek
Seraing Métallos|Seraing|#e30613|K||✦|Seraing
Patro Maasmechelen|Maasmechelen|#ffd100|K||✦|Maasmechelen
Borains Francs|Boussu|#0055a4|W||✦|Boussu
Deinze Leie|Deinze|#e30613|K||✦|Deinze
Mouscron Hurlus|Mouscron|#e30613|#0055a4||✦|Mouscron
Oostende Kustboys|Oostende|#e30613|#00843d||⚓|Oostende
Excelsior Gaume|Virton|#00843d|W||✦|Virton
Tubize Braine|Tubize|#e30613|W||✦|Tubize
Knokke Zoute|Knokke|#e30613|W||✦|Knokke
Olympic Montignies|Charleroi|#0055a4|W||✦|Montignies
`,
  CZE: `
Spartan Praha|Praha|#7a1e2b|W||✦|Letná
Slavie Praha|Praha|#e30613|W|halves|★|Vršovice
Victoria Pilsen|Plzeň|#003da5|#e30613|stripes|✦|Plzeň
Baníci Ostrava|Ostrava|#003da5|W||✦|Ostrava
Slovácko Hradiště|Uherské Hradiště|#003da5|W||✦|Hradiště
Jablonec Bižuterie|Jablonec|#00843d|W||✦|Jablonec
Slovanský Liberec|Liberec|#003da5|W||✦|Liberec
Boleslav Mladí|Mladá Boleslav|W|#00843d||✦|Boleslav
Signum Olomouc|Olomouc|#003da5|W||✦|Olomouc
Votroci Hradec|Hradec Králové|K|W|stripes|✦|Hradec
Bohemka Praha|Praha|#00843d|W|stripes|✦|Vinohrady
Teplice Skláři|Teplice|#ffd100|#003da5||✦|Teplice
Karviná Horníci|Karviná|#00843d|K||✦|Karviná
Pardubice Pernštejn|Pardubice|#e30613|W||✦|Pardubice
Zlín Ševci|Zlín|#ffd100|#003da5||✦|Zlín
Dynamo Budějovice|České Budějovice|#003da5|K||✦|Budějovice
Dukla Dejvice|Praha|#ffd100|#7a1e2b||★|Dejvice
Zbrojaři Brno|Brno|#e30613|W||✦|Brno
Slezsko Opava|Opava|#ffd100|#003da5||✦|Opava
Příbram Horníci|Příbram|K|W||✦|Příbram
Jihlava Vysočani|Jihlava|#ffd100|#003da5||✦|Jihlava
Viktorie Žižkov|Praha|W|#e30613||✦|Žižkov
Chrudim MFC|Chrudim|#e30613|W||✦|Chrudim
Tábor Husité|Tábor|#003da5|W||✦|Tábor
Prostějov Orli|Prostějov|#003da5|W||✦|Prostějov
Vlašim Blaničtí|Vlašim|#003da5|W||✦|Vlašim
Líšeň Brno|Brno|#ffd100|#003da5||✦|Líšeň
Varnsdorf Slovan|Varnsdorf|#003da5|W||✦|Varnsdorf
Ústí Labe|Ústí nad Labem|#003da5|W|stripes|✦|Ústí
Vyškov MFK|Vyškov|#003da5|W||✦|Vyškov
Kroměříž Hanácká|Kroměříž|#e30613|W||✦|Kroměříž
Třinec Železáři|Třinec|#003da5|W||✦|Třinec
`,
  TUR: `
Galata İstanbul|İstanbul|#a90432|#fdb912|halves|✦|Galata
Fener Kadıköy|İstanbul|#ffed00|#002d72|stripes|✦|Fener
Kara Kartal İstanbul|İstanbul|K|W|halves|★|Kara Kartal
Trabzon Fırtına|Trabzon|#8b1e3f|#5bc2e7|stripes|✦|Trabzon
Başak İstanbul|İstanbul|#f58220|#002d72||✦|Başakşehir
Göztepeli İzmir|İzmir|#ffd100|#e30613|halves|✦|Göztepeli
Samsun Karadeniz|Samsun|#e30613|W||✦|Samsun
Eyüp Sultan|İstanbul|#5b2b83|#ffd100||✦|Eyüp
Kasımpaşalı|İstanbul|#002d72|W||⚓|Kasımpaşa
Konya Kartalları|Konya|#00843d|W|stripes|✦|Konya
Antalya Akrepler|Antalya|#e30613|W||✦|Antalya
Alanya Gençlik|Alanya|#f58220|#00843d||✦|Alanya
Kayseri Erciyes|Kayseri|#ffd100|#e30613|stripes|✦|Kayseri
Gaziantep Şahinbey|Gaziantep|#e30613|K|stripes|✦|Gaziantep
Rize Çaycılar|Rize|#00843d|#003da5|stripes|✦|Rize
Karagümrüklü|İstanbul|#e30613|K||✦|Karagümrük
Kocaeli Körfez|İzmit|#00843d|K|stripes|✦|Kocaeli
Gençler Ankara|Ankara|#e30613|K|halves|✦|Gençler
Sivas Yiğidolar|Sivas|#e30613|W||✦|Sivas
Hatay Antakya|Hatay|#7a1e2b|W||✦|Hatay
Bodrum Ege|Bodrum|#00843d|W||✦|Bodrum
Ankara Gücü|Ankara|#ffd100|#002d72|stripes|✦|Ankara Gücü
Bursa Timsahlar|Bursa|#00843d|W|stripes|♛|Bursa
Erzurum Dadaşlar|Erzurum|#003da5|W||✦|Erzurum
Pendik Marmara|İstanbul|#7a1e2b|W||✦|Pendik
Bandırma Gençlik|Bandırma|#e30613|W||✦|Bandırma
Manisa Tarzan|Manisa|K|W||✦|Manisa
Sakarya Adapazarı|Adapazarı|#00843d|K|stripes|✦|Sakarya
Bolu Abant|Bolu|#e30613|W||✦|Bolu
Amed Diyarbakır|Diyarbakır|#00843d|#e30613||✦|Diyarbakır
Iğdır Ağrı|Iğdır|#003da5|W||✦|Iğdır
Adana Demirciler|Adana|#5bc2e7|#002d72|stripes|✦|Adana Demir
Adana Turuncular|Adana|#f58220|W||✦|Adana Turuncu
Altaylılar İzmir|İzmir|K|W|stripes|✦|Alsancak
Karşıyakalılar|İzmir|#00843d|#e30613|stripes|✦|Karşıyaka
Malatya Kayısı|Malatya|#ffd100|#e30613||✦|Malatya
Denizli Horozlar|Denizli|#00843d|K||✦|Denizli
Eskişehir Şimşekler|Eskişehir|#e30613|K|stripes|✦|Eskişehir
Ümraniye Gençlik|İstanbul|#e30613|#002d72||✦|Ümraniye
`,
  NOR: `
Glimt Bodø|Bodø|#ffe500|K||✦|Bodø
Rosenberg Trondheim|Trondheim|W|K||✦|Trondheim
Molde Rosenes|Molde|#003da5|W||✦|Molde
Brand Bergen|Bergen|#e30613|W||✦|Bergen
Vikings Stavanger|Stavanger|#002d72|W||✦|Stavanger
Vålerengen Oslo|Oslo|#002d72|#e30613||✦|Oslo
Lillestrøm Kanari|Lillestrøm|#ffe500|K||✦|Lillestrøm
Fredrikstad Plankebyen|Fredrikstad|W|#e30613||✦|Fredrikstad
Sarpsborg Fossen|Sarpsborg|#003da5|W||✦|Sarpsborg
Tromsø Gutan|Tromsø|#e30613|W|stripes|✦|Tromsø
Godset Drammen|Drammen|#003da5|W||✦|Drammen
Sandefjord Hvalfangerne|Sandefjord|#003da5|W||✦|Sandefjord
Hamar Kameratene|Hamar|#00843d|W||✦|Hamar
KFUK Oslo|Oslo|K|W||✦|Oslo Svart
Kristiansund Klippfisk|Kristiansund|#003da5|W||✦|Kristiansund
Haugesund Måkene|Haugesund|W|K||✦|Haugesund
Starten Kristiansand|Kristiansand|#ffe500|K||✦|Kristiansand
Odds Skien|Skien|W|K||✦|Skien
Aalesund Sunnmøre|Ålesund|#f58220|#003da5||✦|Ålesund
Lynet Oslo|Oslo|#e30613|W||✦|Lynet
Mjøndalen Brunt|Mjøndalen|#6b4226|W||✦|Mjøndalen
Stabekk Bærum|Bærum|#003da5|W||✦|Bærum
Sogndal Fjord|Sogndal|K|W||✦|Sogndal
Ranheim Trønder|Ranheim|#003da5|W||✦|Ranheim
Raufoss Gjøvik|Raufoss|#003da5|W||✦|Raufoss
Kongsvinger Festning|Kongsvinger|#e30613|W||✦|Kongsvinger
Egersund Dalane|Egersund|#003da5|W||✦|Egersund
Åsane Bergen|Bergen|#e30613|W||✦|Åsane
Moss Gule|Moss|#ffe500|K||✦|Moss
Hødda Ulsteinvik|Ulsteinvik|#003da5|W||✦|Ulsteinvik
Jerven Grimstad|Grimstad|#ffe500|K||✦|Grimstad
Bryne Jæren|Bryne|#e30613|W||✦|Bryne
`,
  GRE: `
Olympikos Piraeus|Piraeus|#e30613|W|stripes|✦|Piraeus
Panathinaios|Athina|#00843d|W||♣|Panathinaios
Dikefalos Athina|Athina|#ffd100|K||✦|Dikefalos
POAK Thessaloniki|Thessaloniki|K|W|stripes|✦|Thessaloniki
Areios Thessaloniki|Thessaloniki|#ffd100|K||✦|Areios
Asteri Tripoli|Tripoli|#ffd100|#003da5||★|Tripoli
Omilos Kritis|Heraklion|K|W||✦|Kriti
Atromitoi Peristeri|Athina|#003da5|W||✦|Peristeri
Volos NFC|Volos|#003da5|W||✦|Volos
Panaitolikos|Agrinio|#ffd100|#003da5||✦|Agrinio
Livadiakos|Livadeia|#00843d|W||✦|Livadeia
Kifisia AE|Athina|W|#003da5||✦|Kifisia
Larissaikos|Larissa|#7a1e2b|W||✦|Larissa
Serraikos|Serres|#e30613|W||✦|Serres
Lamiakos|Lamia|#ffd100|#00843d||✦|Lamia
Panionion|Athina|#e30613|#003da5|halves|✦|Nea Smyrni
Ergoteli|Heraklion|#ffd100|K||✦|Ergoteli
Herakles Thessaloniki|Thessaloniki|#003da5|W||✦|Herakles
Gianniotikos|Ioannina|#003da5|W||✦|Ioannina
Kalamata Mavroi|Kalamata|K|W||✦|Kalamata
Xanthi Akritas|Xanthi|K|W||✦|Xanthi
Veroia|Veria|#7a1e2b|W||✦|Veria
Kavala Limani|Kavala|#003da5|W||✦|Kavala
Doxas Drama|Drama|K|#00843d||✦|Drama
Kerkyraikos|Kerkyra|#003da5|W||✦|Kerkyra
Chaniotikos|Chania|#e30613|W||✦|Chania
Aigaleo|Athina|#003da5|W||✦|Egaleo
Ethnikon Piraeus|Piraeus|#003da5|W||✦|Ethnikon
Apollo Smyrni|Athina|#003da5|W||✦|Rizoupoli
Niki Magnesia|Volos|W|#003da5||✦|Volos Lefki
Trikalinos|Trikala|#003da5|#ffd100||✦|Trikala
Karditsiotikos|Karditsa|#6cabdd|W||✦|Karditsa
Ionios Nikaia|Piraeus|#003da5|W||✦|Nikaia
Kozaniotikos|Kozani|#e30613|W||✦|Kozani
Rodiakos|Rodos|#003da5|W||✦|Rodos
Panachaikos|Patra|K|#e30613|stripes|✦|Patra
Kallitheakos|Athina|#ffd100|#003da5||✦|Kallithea
Makedones Evosmos|Thessaloniki|#003da5|W||✦|Evosmos
`,
  AUT: `
Salzburg Bullen|Salzburg|#e30613|W||✦|Salzburg
Storm Graz|Graz|K|W|stripes|♛|Graz
Rapide Wien|Wien|#00843d|W||✦|Rapide
Veilchen Wien|Wien|#5b2b83|W||✦|Favoriten
Linzer AK|Linz|K|W|stripes|✦|Linz
Wolfsberg Wölfe|Wolfsberg|K|W||✦|Wolfsberg
TSG Hartberg|Hartberg|#003da5|W||✦|Hartberg
Linz Stahl|Linz|#003da5|W||✦|Linz Stahl
Kärnten Klagenfurt|Klagenfurt|#5b2b83|W||✦|Klagenfurt
Altach Rheintal|Altach|#ffd100|K||✦|Altach
Tirol Wattens|Wattens|#00843d|W||✦|Wattens
Ried Innviertel|Ried|K|#00843d||✦|Ried
Grazer AC|Graz|#e30613|W||✦|Grazer AC
Admira Südstadt|Mödling|#e30613|K||✦|Mödling
Lustenau Austrianer|Lustenau|#00843d|W||✦|Lustenau
Floridsdorfer FC|Wien|#003da5|W||✦|Floridsdorf
Vienna First|Wien|#003da5|#ffd100||✦|Döbling
St. Pölten Wölfe|St. Pölten|#003da5|#ffd100||✦|St. Pölten
Kapfenberg Falken|Kapfenberg|#e30613|W||✦|Kapfenberg
Amstetten Mostviertel|Amstetten|#e30613|#ffd100||✦|Amstetten
Horn Waldviertel|Horn|#00843d|W||✦|Horn
Bregenz Bodensee|Bregenz|#003da5|W||✦|Bregenz
Wackere Innsbruck|Innsbruck|K|#00843d||✦|Innsbruck
Violette Salzburg|Salzburg|#5b2b83|W||✦|Salzburg Viol.
Leoben Donawitz|Leoben|K|W||✦|Leoben
Hernalser SC|Wien|K|W|hoops|✦|Hernals
Wiener Neustädter|Wiener Neustadt|#003da5|W||✦|Neustadt
Steyr Vorwärtsler|Steyr|#e30613|W||✦|Steyr
`,
  SCO: `
Glasgow Celts|Glasgow|#018749|W|hoops|♣|Celts
Glasgow Gers|Glasgow|#1b458f|W||♛|Gers
Heart of Edinburgh|Edinburgh|#7a1e2b|W||♥|Gorgie
Hibees Edinburgh|Edinburgh|#00843d|W||⚓|Leith
Aberdeen Dons|Aberdeen|#e30613|W||✦|Aberdeen
Dundee Unity|Dundee|#f58220|K||✦|Dundee Unity
Dundee Dark Blues|Dundee|#002d72|W||✦|Dundee DB
Motherwell Steelmen|Motherwell|#f5a12d|#7a1e2b|band|✦|Motherwell
Kilmarnock Killie|Kilmarnock|#003da5|W|stripes|✦|Kilmarnock
St Merrin Paisley|Paisley|K|W|stripes|✦|Paisley
St Johnston Perth|Perth|#003da5|W||✦|Perth
Livingston Lions|Livingston|#ffd100|K||✦|Livingston
Ross Staggies|Dingwall|#002d72|#e30613||✦|Dingwall
Partick Jags|Glasgow|#e30613|#ffd100|halves|✦|Firhill
Dunfermline Pars|Dunfermline|K|W|stripes|✦|Dunfermline
Raith Rangers|Kirkcaldy|#002d72|W||✦|Kirkcaldy
Falkirk Bairns|Falkirk|#002d72|W||✦|Falkirk
Inverness Caley|Inverness|#003da5|#e30613|stripes|✦|Inverness
Ayr Honest Men|Ayr|W|K||✦|Ayr
Queens Spiders|Glasgow|K|W|hoops|✦|Hampden
Greenock Ton|Greenock|#003da5|W|hoops|✦|Greenock
Hamilton Accies|Hamilton|#e30613|W|hoops|✦|Hamilton
Airdrie Diamonds|Airdrie|W|#e30613|chevron|✦|Airdrie
Arbroath Lichties|Arbroath|#7a1e2b|W||✦|Arbroath
Queen o' the South|Dumfries|#003da5|W||✦|Dumfries
Alloa Wasps|Alloa|#ffd100|K|hoops|✦|Alloa
Cove Rovers|Aberdeen|#003da5|W||✦|Cove
Montrose Gable Endies|Montrose|#003da5|W||✦|Montrose
Kelty Herts|Kelty|K|W|hoops|✦|Kelty
Stenhousemuir Warriors|Stenhousemuir|#7a1e2b|W||✦|Larbert
Peterhead Blue Toon|Peterhead|#003da5|W||✦|Peterhead
East Fifers|Methil|K|#ffd100|stripes|✦|Methil
Annan Galabankies|Annan|K|#ffd100||✦|Annan
Clyde Bully Wee|Cumbernauld|W|#e30613||✦|Clydeside
Dumbarton Sons|Dumbarton|#ffd100|K||✦|Dumbarton
Edinburgh Citizens|Edinburgh|W|K||✦|Edinburgh
Elgin Borough|Elgin|K|W|stripes|✦|Elgin
Forfar Loons|Forfar|#002d72|W||✦|Forfar
Stirling Binos|Stirling|#e30613|W||✦|Stirling
Stranraer Blues|Stranraer|#003da5|W||✦|Stranraer
Bonnyrigg Roses|Bonnyrigg|#e30613|W||✦|Bonnyrigg
Berwick Borderers|Berwick|K|#ffd100|stripes|✦|Berwick
`,
  POL: `
Legion Warszawa|Warszawa|W|#00843d||✦|Warszawa
Lechici Poznań|Poznań|#003da5|W||✦|Poznań
Rakowianie Częstochowa|Częstochowa|#e30613|#003da5|halves|✦|Częstochowa
Jagiellonka Białystok|Białystok|#ffd100|#e30613|halves|✦|Białystok
Pogonia Szczecin|Szczecin|#002d72|#7a1e2b|stripes|✦|Szczecin
Górnicy Zabrze|Zabrze|W|#003da5||✦|Zabrze
Krakovia|Kraków|#e30613|W|stripes|✦|Kraków Pasy
Wiślacy Kraków|Kraków|#e30613|W||★|Kraków Gwiazda
Widzewiacy Łódź|Łódź|#e30613|W||✦|Łódź Czerwoni
Łódzki Klub|Łódź|W|#e30613|band|✦|Łódź Biali
Ślązacy Wrocław|Wrocław|#00843d|W||✦|Wrocław
Lechiści Gdańsk|Gdańsk|#00843d|W|stripes|✦|Gdańsk
Arkowcy Gdynia|Gdynia|#ffd100|#003da5||⚓|Gdynia
Miedziowi Lubin|Lubin|#f58220|#00843d||✦|Lubin
Piastowie Gliwice|Gliwice|#003da5|#e30613||✦|Gliwice
Koroniarze Kielce|Kielce|#ffd100|#e30613||✦|Kielce
Motorowcy Lublin|Lublin|#ffd100|#003da5||✦|Lublin
GieKSa Katowice|Katowice|#00843d|#ffd100||✦|Katowice
Radomiacy|Radom|#00843d|W||✦|Radom
Puszczanie Niepołomice|Niepołomice|#ffd100|#00843d||✦|Niepołomice
Stalowcy Mielec|Mielec|W|#003da5||✦|Mielec
Niebiescy Chorzów|Chorzów|#003da5|W||✦|Chorzów
Czarne Koszule Warszawa|Warszawa|K|W||✦|Muranów
Nafciarze Płock|Płock|#003da5|W||✦|Płock
Słoniki Nieciecza|Nieciecza|#f58220|K||✦|Nieciecza
Odrzanie Opole|Opole|#003da5|#e30613||✦|Opole
Tyski Klub|Tychy|#00843d|K||✦|Tychy
Miedzianka Legnica|Legnica|#00843d|#e30613||✦|Legnica
Zagłębiacy Sosnowiec|Sosnowiec|#00843d|W||✦|Sosnowiec
Stalówka Rzeszów|Rzeszów|#003da5|W||✦|Rzeszów
Zniczowcy Pruszków|Pruszków|#ffd100|#e30613||✦|Pruszków
Chrobrzy Głogów|Głogów|#f58220|K||✦|Głogów
Warciarze Poznań|Poznań|#00843d|W||✦|Poznań Zieloni
Górnicy Łęczna|Łęczna|#00843d|K||✦|Łęczna
Wigierscy Suwałki|Suwałki|W|#003da5||✦|Suwałki
Olimpijczycy Grudziądz|Grudziądz|W|#00843d||✦|Grudziądz
`,
};

// Closer looks for the best-known clubs: "home | away | crest". Leave a part
// empty to keep the default. Kits are "main,second[,third][,design]"; crests are
// "shape,designs,background,design colour,crest colour,rim colour", where designs
// are emblem ids from emblems.ts joined by "+" (the first is the main one) and
// "text:ABC" draws letters. Kits follow the clubs' recent home and away colours;
// crests only echo the real badge (its shape, colours and main figure).
const LOOKS: Record<string, string> = {
  // England
  'Manchester Citizens': '|#1b2a4a,S||circle,ship+star,,Y,S,Y',
  'Highbury Gunners': '#ef0107,W,,sleeves|#111111,#d4af37|heater,cannon,,#d4af37,#ef0107,#d4af37',
  'Liverpool Reds': '|W,#c8102e|shield,bird+flame,,Y,#c8102e,Y',
  'Chelsea Blues': '|W,#034694|circle,lion+star,,Y,#034694,Y',
  'Manchester Unity': '|W,#da291c|shield,trident+ship,,Y,#da291c,Y',
  'Tottenham Lilywhites': '|N,W|shield,bird+ball,,N,W,N',
  'Newcastle Magpies': '|W,K|circle,castle+wave,,W,K,W',
  'Aston Villans': '#670e36,#95bfe5,,sleeves|W,#670e36|shield,lion+star,,Y,#95bfe5,#670e36',
  'West Ham Irons': '#7a263a,#1bb1e7,,sleeves|W,#7a263a|shield,hammers+castle,,#7a263a,#1bb1e7,#7a263a',
  'Everton Toffees': '|W,#003399|shield,tower,,W,#003399,W',
  'Nottingham Foresters': '|W,#dd0000|circle,tree,,W,#dd0000,W',
  'Crystal Eagles': '|W,#1b458f|shield,eagle+ball,,#1b458f,W,#c4122e',
  'Bournemouth Cherries': '|W,R|shield,bird,,K,R,K',
  'Wolverhampton Wolves': '|K,#fdb913|hexagon,wolf,,K,#fdb913,K',
  'Brentford Bees': '|N,Y|circle,bee,,K,R,W',
  'Fulham Cottagers': '|K,W|shield,text:FC,,K,W,K',
  'Leicester Foxes': '|W,#003090|circle,wolf,,#f58220,#003090,W',
  'Leeds Unity': '|N,Y|shield,rose,,Y,W,N',
  'Sunderland Lads': '#eb172b,W,,stripes|N,#eb172b|shield,ship+lion,,K,#eb172b,K',
  'Ipswich Townies': '|R,W|shield,knight,,W,#0033a0,W',
  'Southampton Saints': '|N,Y|circle,tree+ball,,W,#d71920,W',
  'Brighton Albion': '#0057b8,W,,stripes|K,Y|circle,bird,,W,#0057b8,W',
  // Spain
  'Royal Madrid': '|K,#febe10|circle,crown+ring,,#febe10,W,#febe10',
  'CF Barcelona': '|#ffd100,#a50044|ogee,cross+text:CFB,quarters,#ffd100,#a50044,#ffd100',
  'Madrid Atlético': '|N,#cb3524|shield,tree+bull,stripes,W,#cb3524,N',
  'Atlético Bilbao': '|N,W|shield,cross+tree,stripes,W,#ee2523,K',
  'Royal Sociedad': '|R,W|circle,crown+ball,,W,#0067b1,#ffd100',
  'Villarreal Submarines': '|N,#ffe667|circle,ship,,#ffe667,#005187,#ffe667',
  'Royal Betis': '|#ffd100,#00954c|circle,crown,stripes,W,#00954c,#ffd100',
  'Sevilla CF': '|R,W|heater,text:SFC,halves,K,W,R',
  'Valencia FC': '|K,#f58220|circle,bird,,K,#f58220,K',
  // Germany
  'FC Bavaria München': '|W,#dc052d|roundel,diamond+text:FCB,,B,W,#dc052d',
  'BV Dortmund': '|K,#fde100|roundel,text:BVB,,K,#fde100,K',
  'Leverkusen 04': '|W,K|roundel,cross,,#e32221,W,K',
  'Rasensport Leipzig': '|N,R|oval,bull,,R,W,#ffd100',
  'VfR Stuttgart': '|N,R|heater,knight,band,K,#ffd100,#e32219',
  'Eintracht Frankfort': '|W,K|circle,eagle,,K,W,K',
  'Borussia Niederrhein': '|K,#00a651|diamond,text:BN,,K,W,#00a651',
  'VfB Wolfsburg': '|W,#65b32e|circle,castle,,W,#65b32e,W',
  'Weser Bremen': '|W,#1d9053|diamond,text:W,,W,#1d9053,W',
  'Hamburger FC': '|K,W|diamond,diamond,,K,W,K',
  'St. Pauli Kiez': '|W,#5b3a29|heater,text:STP,,W,#5b3a29,W',
  'Union Köpenick': '|W,#eb1923|circle,text:U,,W,#eb1923,#ffd100',
  'Schalke Knappen': '|W,#004d9d|circle,text:S04,,W,#004d9d,W',
  'FC Cologne': '|W,#ed1c24|shield,bull,,#ed1c24,W,#ed1c24',
  // Italy
  'Inter Milano': '|W,#0068a8|roundel,text:IM,ring,#ffd100,#0068a8,K',
  'AC Milano': '|W,#fb090b|oval,cross,stripes,#fb090b,W,K',
  'Juvenes Torino': '|#ffd100,K|oval,text:J,stripes,#ffd100,K,W',
  'AC Napoli': '|W,#12a0d7|circle,text:N,,W,#12a0d7,W',
  'Dea Bergamo': '|W,#1e71b8|circle,crown,stripes,W,#1e71b8,K',
  'AC Roma': '|W,#8e1f2f|french,wolf,,#f0bc42,#8e1f2f,#f0bc42',
  'Latium Roma': '|K,#87d8f7|shield,eagle,,#ffd100,#87d8f7,W',
  'AC Fiorenza': '|W,#482e92|ogee,fleur,,#d71920,W,#482e92',
  'Toro Granata': '|W,#8a1e03|oval,bull,,#ffd100,#8a1e03,#ffd100',
  'AC Parma': '|K,W|shield,cross,,K,W,K',
  'Bologna AC': '|W,#a21c26|shield,cross,stripes,W,#1a2f48,#a21c26',
  // France
  'Paris Germain': '|W,#004170|circle,tower+fleur,,#da291c,#004170,W',
  'Olympia Marseille': '|#0b1f4b,W|shield,text:OM,,#2faee0,W,#ffd100',
  'FC Monaco': '|K,#e7172b|shield,crown,halves,#ffd100,W,#e7172b',
  'Lille Dogues': '|W,#e01e13|shield,text:L,,W,#20325f,#e01e13',
  'Olympia Lyon': '|N,R|circle,lion,,W,#0b1f4b,#da0812',
  'Gym Nice': '|W,K|shield,eagle,stripes,#ffd100,#e30613,K',
  'Racing Artois': '|K,#ffe000|shield,crown,halves,#ffe000,#e30613,#ffe000',
  'Stade Rennes': '|W,#e13327|circle,text:R,halves,W,K,#e13327',
  'Girondais Bordeaux': '|W,N|shield,anchor,chevron,W,#002b5c,W',
  // Netherlands
  'PVS Eindhoven': '|K,#ed1c24|circle,text:PVS,,#ed1c24,W,#ed1c24',
  'Ajacieden Amsterdam': '|N,W|circle,knight,,W,#d2122e,#d2122e',
  'Feijenoord Rotterdam': '|K,#e30613|shield,text:F,halves,W,#e30613,K',
  'Alkmaar Zaanstreek': '|W,#db0021|square,text:AZ,,W,#db0021,W',
  'Twente Tukkers': '|W,#e30613|square,knight,,W,#e30613,W',
  // Portugal
  'Benfiquista Lisboa': '|K,#e30613|circle,eagle+wheel,,#ffd100,#e30613,#ffd100',
  'Porto Dragões': '|#f58220,#003893|shield,crown+ball,,#ffd100,#003893,W',
  'Sporting Lisboa': '|K,#00843d|shield,lion,,#ffd100,#00843d,W',
  'Braga Arsenalistas': '|W,#e30613|shield,tower,,#ffd100,#e30613,#ffd100',
  'Conquistadores Guimarães': '|K,W|shield,castle,,K,W,K',
  'Boa Vista Porto': '|W,K|shield,cross,quarters,W,K,W',
  // Belgium
  'Club Bruges': '|W,#0055a4|circle,lion,,#ffd100,#0055a4,K',
  'Sporting Anderlecht': '|W,#4f2683|french,text:RSCA,,#4f2683,W,#4f2683',
  'Unie Sint-Gillis': '|B,#ffd100|circle,text:USG,,#0055a4,#ffd100,#0055a4',
  'Racing Genk': '|W,#0055a4|square,text:G,,W,#0055a4,W',
  'Standaard Luik': '|W,#e30613|heater,text:S,,W,#e30613,W',
  // Czechia
  'Spartan Praha': '|W,#7a1e2b|circle,text:SP,,#7a1e2b,W,#7a1e2b',
  'Slavie Praha': '|R,W|circle,star,halves,#e30613,W,#e30613',
  'Victoria Pilsen': '|W,#003da5|circle,text:VP,halves,W,#003da5,#e30613',
  // Turkey
  'Galata İstanbul': '|W,#a90432|circle,text:GS,halves,#fdb912,#a90432,#fdb912',
  'Fener Kadıköy': '|N,#ffed00|circle,flame,stripes,#ffed00,#002d72,#ffed00',
  'Kara Kartal İstanbul': '|W,K|square,eagle,halves,W,K,W',
  'Trabzon Fırtına': '|#5bc2e7,#8b1e3f|circle,wave,stripes,#5bc2e7,#8b1e3f,#5bc2e7',
  // Norway, Greece, Austria
  'Glimt Bodø': '|W,K|square,sun,,K,#ffe500,K',
  'Rosenberg Trondheim': '|K,W|circle,rose,,K,W,K',
  'Olympikos Piraeus': '|W,#e30613|shield,text:O,,#e30613,W,#e30613',
  'Panathinaios': '|W,#00843d|circle,clover,,W,#00843d,W',
  'Dikefalos Athina': '|K,#ffd100|shield,eagle,,K,#ffd100,K',
  'POAK Thessaloniki': '|W,K|circle,eagle,,K,W,K',
  'Salzburg Bullen': '|N,R|circle,bull,,R,W,#ffd100',
  'Storm Graz': '|K,W|circle,wolf,,K,W,K',
  'Rapide Wien': '|W,#00843d|circle,text:RW,,W,#00843d,W',
  'Veilchen Wien': '|W,#5b2b83|circle,text:FAK,,W,#5b2b83,W',
  // Scotland
  'Glasgow Celts': '|K,#ffd100|circle,clover+ring,,#018749,W,#018749',
  'Glasgow Gers': '|W,#1b458f|square,lion,,#d71920,W,#1b458f',
  'Heart of Edinburgh': '|W,#7a1e2b|circle,heart,,#7a1e2b,W,#7a1e2b',
  'Hibees Edinburgh': '|W,#00843d|circle,castle+ship,,W,#00843d,W',
  'Aberdeen Dons': '|W,#e30613|circle,castle,,W,#e30613,W',
  // Poland
  'Legion Warszawa': '|K,#00843d|shield,text:L,,W,#00843d,W',
  'Lechici Poznań': '|W,#003da5|shield,text:KKS,,W,#003da5,W',
  'Krakovia': '|W,#e30613|circle,text:C,stripes,#e30613,W,#e30613',
  'Wiślacy Kraków': '|W,#e30613|shield,star,,W,#e30613,W',
};

const NATION_SHAPES: Record<NationId, BadgeShape[]> = {
  ENG: ['shield', 'heater', 'circle', 'shield', 'pennant'],
  ESP: ['heater', 'french', 'circle', 'ogee', 'shield'],
  GER: ['roundel', 'circle', 'diamond', 'heater', 'roundel'],
  ITA: ['shield', 'oval', 'circle', 'french', 'heater'],
  FRA: ['shield', 'circle', 'heater', 'french', 'square'],
  NED: ['circle', 'shield', 'square', 'heater', 'roundel'],
  POR: ['shield', 'circle', 'heater', 'french', 'shield'],
  BEL: ['circle', 'heater', 'shield', 'square', 'french'],
  CZE: ['circle', 'shield', 'heater', 'roundel', 'diamond'],
  TUR: ['circle', 'shield', 'roundel', 'square', 'circle'],
  NOR: ['shield', 'circle', 'heater', 'roundel', 'square'],
  GRE: ['circle', 'shield', 'roundel', 'heater', 'oval'],
  AUT: ['circle', 'shield', 'roundel', 'heater', 'diamond'],
  SCO: ['circle', 'shield', 'heater', 'roundel', 'pennant'],
  POL: ['shield', 'circle', 'heater', 'roundel', 'diamond'],
};

const GENERIC_EMBLEMS = ['ball', 'star', 'tower', 'castle', 'crown', 'tree', 'eagle', 'lion', 'bird', 'wheel', 'knight', 'cross', 'anchor', 'wolf', 'bull', 'sun', 'star6'];

function colour(v: string): string {
  return COLOURS[v] ?? v.toLowerCase();
}

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const KIT_DESIGNS: KitPattern[] = ['plain', 'sleeves', 'stripes', 'pinstripes', 'hoops', 'halves', 'quarters', 'sash', 'band', 'chevron', 'tricolour'];
const PATTERNS: BadgePattern[] = ['plain', 'stripes', 'hoops', 'halves', 'sash', 'quarters', 'cross', 'band', 'chevron'];

function kitFrom(spec: string, fallback: Kit): Kit {
  if (!spec) return fallback;
  const [p, s, t, design] = spec.split(',').map((f) => f.trim());
  const kit: Kit = { primary: colour(p), secondary: colour(s), pattern: KIT_DESIGNS.includes(design as KitPattern) ? (design as KitPattern) : 'plain' };
  if (t) kit.tertiary = colour(t);
  return kit;
}

function isLight(hex: string): boolean {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
}

/** A change kit for clubs without a known one: white with the home colour, or the second colour for clubs that play in white. */
function defaultAway(home: Kit): Kit {
  return isLight(home.primary) ? { primary: home.secondary, secondary: '#ffffff', pattern: 'plain' } : { primary: '#ffffff', secondary: home.primary, pattern: 'plain' };
}

function crestFrom(spec: string, name: string, nation: NationId, home: Kit, icon: string | null): Badge {
  const [shape, designs, background, design, fill, rim] = (spec || '').split(',').map((f) => f.trim());
  const h = hash(name);
  const shapes = NATION_SHAPES[nation];
  const crestShape = (CREST_SHAPE_BY_ID[shape]?.id ?? shapes[h % shapes.length]) as BadgeShape;
  const kitPattern = home.pattern ?? 'plain';
  const pattern = PATTERNS.includes(background as BadgePattern)
    ? (background as BadgePattern)
    : !background
      ? PATTERNS.includes(kitPattern as BadgePattern) && !spec ? (kitPattern as BadgePattern) : 'plain'
      : 'plain';
  const badgeFill = fill ? colour(fill) : home.primary;
  const badgeRim = rim ? colour(rim) : home.secondary;
  const designColour = design ? colour(design) : badgeRim;
  const ids = (designs || (icon && GLYPH_EMBLEM[icon]) || GENERIC_EMBLEMS[(h >>> 8) % GENERIC_EMBLEMS.length]).split('+');
  const cy = CREST_SHAPE_BY_ID[crestShape].cy;
  const layer = (id: string, x: number, y: number, size: number, colourOf = designColour): BadgeLayer =>
    id.startsWith('text:') ? { emblem: 'text', text: id.slice(5), colour: colourOf, x, y, size } : { emblem: id, colour: colourOf, x, y, size };
  const layers: BadgeLayer[] = [];
  const patterned = pattern !== 'plain';
  if (patterned) {
    layers.push({ emblem: 'circle', colour: badgeFill, x: 50, y: cy, size: 1 });
    layers.push({ emblem: 'ring', colour: badgeRim, x: 50, y: cy, size: 1 });
  }
  const main = patterned ? 0.62 : 0.95;
  if (ids.length > 1) {
    layers.push(layer(ids[0], 50, cy + 6, main * 0.85));
    layers.push(layer(ids[1], 50, cy - 24, main * 0.4));
  } else {
    layers.push(layer(ids[0], 50, cy, main));
  }
  return { shape: crestShape, icon: '', pattern, fill: badgeFill, patternColour: badgeRim, rim: badgeRim, layers };
}

function parse(text: string, nation: NationId): RealClub[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [name, town, primary, secondary, pattern, icon, short] = line.split('|').map((f) => f.trim());
      const [homeSpec = '', awaySpec = '', crestSpec = ''] = (LOOKS[name] ?? '').split('|');
      const design = KIT_DESIGNS.includes(pattern as KitPattern) ? (pattern as KitPattern) : 'plain';
      const kit = kitFrom(homeSpec, { primary: colour(primary), secondary: colour(secondary), pattern: design });
      const glyph = icon && icon !== '✦' ? icon : null;
      return {
        name,
        town,
        short: short || (town.length <= 14 ? town : name.slice(0, 14)),
        kit,
        away: kitFrom(awaySpec, defaultAway(kit)),
        badge: crestFrom(crestSpec, name, nation, kit, glyph),
      };
    });
}

const cache: Partial<Record<NationId, RealClub[]>> = {};

/** The nation's look-alike clubs, biggest first. */
export function realClubs(nation: NationId): RealClub[] {
  return (cache[nation] ??= parse(LISTS[nation] ?? '', nation));
}

