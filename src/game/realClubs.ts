import type { Badge, BadgePattern, Kit, NationId } from './types';

// Look-alike clubs: each line stands for a real club of the nation, so a fan
// recognises it, without using the club's official name, crest or trademarks.
// Names are built from the city or district and the club's colours (in the
// local language), kits use the real colours, and crests are generic shapes
// with a pattern and symbol in the spirit of the real badge, never a copy.
//
// Lists run from the biggest club down. New careers hand them out from the top
// division down, so the big names start in the top flight; clubs beyond the
// end of a list are made up as before.
//
// Line format: Name | Town | main colour | second colour | crest pattern | crest symbol | short name
// Colours are hex codes or one of the letters in COLOURS. Empty fields take the defaults:
// pattern plain, a random symbol, and the town (or the name) as the short name.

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
  kit: Kit;
  pattern: BadgePattern;
  /** Crest symbol, or null for a random one. */
  icon: string | null;
}

const LISTS: Record<NationId, string> = {
  ENG: `
Manchester Blue|Manchester|S|W||⚓|Man Blue
North London Red|London|#ef0107|W|band|♜|N. London Red
Merseyside Red|Liverpool|#c8102e|W||✦|Mersey Red
West London Blue|London|#034694|W||♛|W. London Blue
Manchester Red|Manchester|#da291c|W||♆|Man Red
Tottenham White|London|W|N||⚑|Tottenham
Tyneside Stripes|Newcastle|K|W|stripes|♜|Tyneside
Aston Claret|Birmingham|#670e36|#95bfe5||♛|Aston
Sussex Blue|Brighton|B|W|stripes|✦|Sussex
East London Claret|London|#7a263a|#1bb1e7||⚒|E. London
Merseyside Blue|Liverpool|#003399|W||♜|Mersey Blue
Nottingham Red|Nottingham|#dd0000|W||♣|Nottingham Red
South London Eagles|London|#1b458f|#c4122e|stripes|✦|S. London
Dorset Red|Bournemouth|R|K|stripes|✦|Dorset
Wolverhampton Gold|Wolverhampton|#fdb913|K||★|Wolverhampton
Thames Red|London|#e30613|W|stripes|⬢|Thames Red
Fulham White|London|W|K||❖|Fulham
Leicester Blue|Leicester|#003090|#fdbe11||✦|Leicester
Leeds White|Leeds|W|#1d428a||❀|Leeds
Wearside Red|Sunderland|#eb172b|W|stripes|♜|Wearside
Suffolk Blue|Ipswich|#0033a0|W||♞|Suffolk
Southampton Red|Southampton|#d71920|W|stripes|✚|Southampton
Burnley Claret|Burnley|#6c1d45|#99d6ea||⚑|Burnley
Sheffield Red|Sheffield|#ee2737|W|stripes|⚔|Sheffield Red
Sheffield Blue|Sheffield|#1e4b9e|W|stripes|☀|Sheffield Blue
Teesside Red|Middlesbrough|#e11b22|W||♛|Teesside
Norfolk Yellow|Norwich|#fff200|#00a650||✦|Norfolk
West Midlands Blue|West Bromwich|#122f67|W|stripes|✦|W. Midlands
Herts Gold|Watford|#fbee23|#ed2127||♞|Herts Gold
Coventry Sky|Coventry|#59cbe8|W||♞|Coventry
Potteries Red|Stoke|#e03a3e|W|stripes|⚙|Potteries
Humber Amber|Hull|#f5a12d|K|stripes|✦|Humber
Derby White|Derby|W|K||✦|Derby
Shepherds Bush Hoops|London|#1d5ba4|W|hoops|★|Shepherds Bush
Bristol Red|Bristol|#e21a23|W||♜|Bristol Red
Blackburn Blue|Blackburn|#009ee0|W|halves|❀|Blackburn
Docklands Blue|London|#001d5e|W||♛|Docklands
Preston White|Preston|W|#0a1c4b||✚|Preston
Swansea White|Swansea|W|K||✦|Swansea
Cardiff Blue|Cardiff|#0070b5|W||✦|Cardiff
Portsmouth Blue|Portsmouth|#001489|W||☾|Portsmouth
Devon Green|Plymouth|#00573f|W||⚓|Devon Green
Luton Orange|Luton|#f78f1e|#002d62||✦|Luton
Birmingham Blue|Birmingham|#0033a0|W||✦|Birmingham
Oxford Yellow|Oxford|#fbe122|#002147||♞|Oxford
Greenwich Red|London|#d4021d|W||⚔|Greenwich
Wrexham Red|Wrexham|#d71a21|W||♛|Wrexham
Bolton White|Bolton|W|#263c7e||✦|Bolton
Barnsley Red|Barnsley|R|W||✦|Barnsley
Huddersfield Stripes|Huddersfield|#0e63ad|W|stripes|✦|Huddersfield
Wigan Blue|Wigan|#1d59af|W|stripes|✦|Wigan
Rotherham Red|Rotherham|#e31b23|W||✦|Rotherham
Berkshire Blue|Reading|#004494|W|hoops|✦|Berkshire
Peterborough Blue|Peterborough|#0066b3|W||✦|Peterborough
Bristol Blue|Bristol|#1a3a8c|W|quarters|✦|Bristol Blue
Lincoln Red|Lincoln|#e21e26|W|stripes|✦|Lincoln
Stockport Blue|Stockport|#1d4f91|W||✦|Stockport
Mansfield Amber|Mansfield|#f5a12d|#1e3b8b||✦|Mansfield
Blackpool Tangerine|Blackpool|#f68712|W||✦|Blackpool
Leyton Red|London|#c70101|W||✦|Leyton
Northampton Claret|Northampton|#8b1b3f|W||✦|Northampton
Exeter Red|Exeter|#d21f26|W|stripes|✦|Exeter
Cambridge Amber|Cambridge|#f6a01a|K||✦|Cambridge
Burton Yellow|Burton|#fde100|K||✦|Burton
Shropshire Blue|Shrewsbury|#0066b3|#f5d100||✦|Shropshire
Wycombe Quarters|Wycombe|#1e3e8c|#87ceeb|quarters|✦|Wycombe
Crawley Red|Crawley|#d2232a|W||✦|Crawley
Burslem White|Stoke|W|K||✦|Burslem
Doncaster Red|Doncaster|#e21e26|W|hoops|✦|Doncaster
Medway Blue|Gillingham|#0a50a1|W||✦|Medway
Nottingham Stripes|Nottingham|K|W|stripes|✦|Notts Stripes
Milton Keynes White|Milton Keynes|W|K||✦|Milton Keynes
`,
  ESP: `
Madrid Blanco|Madrid|W|#febe10||♛|Madrid Blanco
Barcelona Blaugrana|Barcelona|#a50044|#004d98|stripes|✚|Barcelona
Madrid Rojiblanco|Madrid|#cb3524|W|stripes|♣|Rojiblanco
Bilbao Rojiblanco|Bilbao|#ee2523|W|stripes|✚|Bilbao
Donostia Azul|San Sebastián|#0067b1|W|stripes|♛|Donostia
Villarreal Amarillo|Villarreal|#ffe667|#005187||✦|Villarreal
Sevilla Verdiblanco|Sevilla|#00954c|W|stripes|♛|Verdiblanco
Sevilla Blanco|Sevilla|W|#d71920||✦|Sevilla Blanco
Valencia Blanquinegro|Valencia|W|K||✦|Valencia
Girona Blanquivermell|Girona|#cd2534|W|stripes|✦|Girona
Vigo Celeste|Vigo|#8ac3ee|W||✚|Vigo
Pamplona Rojillo|Pamplona|#d91a21|#0a346f||✦|Pamplona
Mallorca Bermellón|Palma|#e20613|K||♛|Mallorca
Vallecas Franja|Madrid|W|#e53027|sash|⚡|Vallecas
Getafe Azulón|Getafe|#005999|W||✦|Getafe
Cornellà Blanquiazul|Barcelona|#007fc8|W|stripes|✦|Cornellà
Vitoria Albiazul|Vitoria|#0761af|W|stripes|✦|Vitoria
Gran Canaria Amarillo|Las Palmas|#ffe400|#0055a4||☀|Gran Canaria
Orriols Azulgrana|Valencia|#004d98|#b4053f|stripes|✦|Orriols
Valladolid Blanquivioleta|Valladolid|#921b88|W|stripes|✦|Valladolid
Elche Franjiverde|Elche|W|#05642c|band|✦|Elche
Oviedo Azul|Oviedo|#0056a3|W||♛|Oviedo
Leganés Blanquiazul|Leganés|W|#0055a4|stripes|✦|Leganés
Gijón Rojiblanco|Gijón|#e21e26|W|stripes|✦|Gijón
Santander Verdiblanco|Santander|W|#00843d||✦|Santander
Zaragoza Blanquillo|Zaragoza|W|#0033a0||♛|Zaragoza
Coruña Blanquiazul|A Coruña|W|#0067b1|stripes|✦|Coruña
Málaga Boquerón|Málaga|#5fa8dc|W|stripes|✦|Málaga
Granada Rojiblanco|Granada|#c8102e|W|hoops|✦|Granada
Cádiz Amarillo|Cádiz|#ffe500|#0033a0||✦|Cádiz
Almería Rojiblanco|Almería|#e30613|W|stripes|✦|Almería
Tenerife Blanquiazul|Tenerife|W|#003da5||✦|Tenerife
Eibar Armero|Eibar|#7c1d2e|#003a70|stripes|⚔|Eibar
Huesca Azulgrana|Huesca|#003c8f|#a6192e|stripes|✦|Huesca
Miranda Rojillo|Miranda de Ebro|#cf0a2c|K||✦|Miranda
Albacete Blanco|Albacete|W|K||✦|Albacete
Burgos Blanquinegro|Burgos|W|K|stripes|♜|Burgos
Castellón Albinegro|Castellón|W|K|stripes|✦|Castellón
Córdoba Blanquiverde|Córdoba|W|#00843d|stripes|✦|Córdoba
Cartagena Blanquinegro|Cartagena|K|W|stripes|✦|Cartagena
Ferrol Verde|Ferrol|#006633|W||⚓|Ferrol
Sabadell Arlequinado|Sabadell|#0055a4|W|quarters|✦|Sabadell
Alicante Blanquiazul|Alicante|#003da5|W|stripes|✦|Alicante
Huelva Decano|Huelva|#003da5|W|stripes|✦|Huelva
`,
  GER: `
München Rot|München|#dc052d|W||❖|München Rot
Dortmund Gelb|Dortmund|#fde100|K||⬢|Dortmund
Leverkusen Rot|Leverkusen|#e32221|K||✚|Leverkusen
Leipzig Rot|Leipzig|#dd0741|W||★|Leipzig
Stuttgart Weiß-Rot|Stuttgart|W|#e32219|band|♞|Stuttgart
Frankfurt Rot-Schwarz|Frankfurt|#e1000f|K||✦|Frankfurt
Gladbach Grün-Weiß|Mönchengladbach|W|#00a651|band|✦|Gladbach
Wolfsburg Grün|Wolfsburg|#65b32e|W||♜|Wolfsburg
Breisgau Rot|Freiburg|#e30613|K||✦|Breisgau
Bremen Grün|Bremen|#1d9053|W||❖|Bremen
Köpenick Rot|Berlin|#eb1923|W||✦|Köpenick
Berlin Blau|Berlin|#005ca9|W|stripes|⚑|Berlin Blau
Mainz Rot|Mainz|#c3141e|W||✦|Mainz
Kraichgau Blau|Sinsheim|#1c63b7|W||✦|Kraichgau
Augsburg Rot-Grün|Augsburg|#ba3733|#46714d||✦|Augsburg
Köln Rot-Weiß|Köln|#ed1c24|W||✦|Köln
Hamburg Blau|Hamburg|#0a3f86|W||❖|Hamburg Blau
Hamburg Braun|Hamburg|#5b3a29|W||★|Hamburg Braun
Heidenheim Rot-Blau|Heidenheim|#e30613|#003b79||✦|Heidenheim
Bochum Blau|Bochum|#005ba4|W||✦|Bochum
Gelsenkirchen Blau|Gelsenkirchen|#004d9d|W||✦|Gelsenkirchen
Darmstadt Blau|Darmstadt|#004e9e|W||⚜|Darmstadt
Düsseldorf Rot|Düsseldorf|#da251d|W||✦|Düsseldorf
Hannover Rot|Hannover|#c8102e|K||✦|Hannover
Pfalz Rot|Kaiserslautern|#c8102e|W||✦|Pfalz
Franken Rot|Nürnberg|#aa1124|K||✦|Franken
Karlsruhe Blau|Karlsruhe|#00468c|W||✦|Karlsruhe
Paderborn Blau|Paderborn|#005ca9|K||✦|Paderborn
Magdeburg Blau|Magdeburg|#00539f|W||✦|Magdeburg
Fürth Grün|Fürth|#007a33|W||♣|Fürth
Elversberg Schwarz|Elversberg|K|W||✦|Elversberg
Braunschweig Gelb-Blau|Braunschweig|#ffe500|#004b9d||♛|Braunschweig
Münster Grün|Münster|#00845b|K||✦|Münster
Kiel Blau|Kiel|#00539f|W||⚓|Kiel
Bielefeld Blau|Bielefeld|#005ca9|K||✦|Bielefeld
Dresden Gelb-Schwarz|Dresden|#ffdd00|K||✦|Dresden
Ulm Schwarz|Ulm|K|W||✦|Ulm
Regensburg Rot|Regensburg|#d20515|W||✚|Regensburg
München Blau|München|#0069b4|W||♛|München Blau
Rostock Blau|Rostock|#00519e|W||⚓|Rostock
Aachen Gelb|Aachen|#ffed00|K||✦|Aachen
Duisburg Blau|Duisburg|#004b9d|W|hoops|✦|Duisburg
`,
  ITA: `
Milano Nerazzurri|Milano|#0068a8|K|stripes|✦|Nerazzurri
Milano Rossoneri|Milano|#fb090b|K|stripes|✚|Rossoneri
Torino Bianconeri|Torino|K|W|stripes|★|Bianconeri
Napoli Azzurri|Napoli|#12a0d7|W||✦|Napoli
Bergamo Nerazzurri|Bergamo|#1e71b8|K|stripes|✦|Bergamo
Roma Giallorossi|Roma|#8e1f2f|#f0bc42||♞|Giallorossi
Roma Biancocelesti|Roma|#87d8f7|W||✦|Biancocelesti
Firenze Viola|Firenze|#482e92|W||⚜|Firenze
Bologna Rossoblu|Bologna|#1a2f48|#a21c26|stripes|✦|Bologna
Torino Granata|Torino|#8a1e03|W||♞|Granata
Como Lariani|Como|#1c3a6b|W||✦|Como
Friuli Bianconeri|Udine|W|K|stripes|✦|Friuli
Genova Rossoblu|Genova|#a51a2e|#002147|halves|✚|Rossoblu
Genova Blucerchiati|Genova|#1b5497|W|hoops|✦|Blucerchiati
Sardegna Rossoblu|Cagliari|#a6192e|#002350|halves|✦|Sardegna
Salento Giallorossi|Lecce|#ffe000|#d40a1c|stripes|✦|Salento
Parma Crociati|Parma|W|K|cross|✚|Parma
Verona Gialloblu|Verona|#003b7a|#ffd500||✦|Verona
Empoli Azzurri|Empoli|#00579c|W||✦|Empoli
Sassuolo Neroverdi|Sassuolo|#00a752|K|stripes|✦|Sassuolo
Palermo Rosanero|Palermo|#f5b5c8|K||✦|Palermo
Venezia Lagunari|Venezia|K|#f26522||♛|Venezia
Cremona Grigiorossi|Cremona|A|#c8102e|stripes|✦|Cremona
Monza Biancorossi|Monza|#e30613|W|halves|✦|Monza
Pisa Nerazzurri|Pisa|K|#0068a8|stripes|✚|Pisa
La Spezia Aquilotti|La Spezia|W|K||⚓|La Spezia
Bari Biancorossi|Bari|W|#e30613||✦|Bari
Brescia Biancazzurri|Brescia|#004b9d|W|chevron|✦|Brescia
Salerno Granata|Salerno|#7a1e2b|W||✦|Salerno
Frosinone Gialloblu|Frosinone|#ffd700|#0033a0||✦|Frosinone
Catanzaro Giallorossi|Catanzaro|#ffd100|#c8102e|halves|✦|Catanzaro
Modena Canarini|Modena|#ffd800|#004b9d||✦|Modena
Reggio Granata|Reggio Emilia|#8b1a1a|W||✦|Reggio
Cesena Bianconeri|Cesena|W|K||✦|Cesena
Padova Biancoscudati|Padova|W|#c8102e||✚|Padova
Carrara Azzurri|Carrara|#ffd100|#004b9d|stripes|✦|Carrara
Bolzano Biancorossi|Bolzano|#e30613|W||✦|Bolzano
Stabia Gialloblu|Castellammare|#ffd100|#0033a0||✦|Stabia
Mantova Biancorossi|Mantova|W|#e30613|sash|✦|Mantova
Irpinia Verdi|Avellino|#00843d|W||♞|Avellino
Terni Rossoverdi|Terni|#e30613|#00843d|stripes|✦|Terni
Trieste Alabardati|Trieste|#e30613|W||⚔|Trieste
Perugia Grifoni|Perugia|#c8102e|W||✦|Perugia
Catania Rossazzurri|Catania|#e30613|#0033a0|stripes|✦|Catania
Vicenza Biancorossi|Vicenza|#e30613|W|stripes|✦|Vicenza
Pescara Biancazzurri|Pescara|W|#3aa6dd|stripes|✦|Pescara
`,
  FRA: `
Paris Bleu|Paris|#004170|#da291c|band|⚜|Paris Bleu
Marseille Blanc|Marseille|W|#2faee0||★|Marseille
Monaco Rouge et Blanc|Monaco|#e7172b|W|sash|♛|Monaco
Lille Rouge|Lille|#e01e13|#20325f||✦|Lille
Lyon Blanc|Lyon|W|#da0812||♞|Lyon
Nice Rouge et Noir|Nice|#e30613|K|stripes|✦|Nice
Lens Sang et Or|Lens|#ffe000|#e30613|halves|✦|Lens
Rennes Rouge et Noir|Rennes|#e13327|K||✚|Rennes
Alsace Bleu|Strasbourg|#009fe3|W||✚|Strasbourg
Brest Rouge|Brest|#e30613|W||⚓|Brest
Toulouse Violet|Toulouse|#5b2b83|W||✚|Toulouse
Nantes Jaune|Nantes|#fcd405|#00843d||✦|Nantes
Reims Rouge|Reims|#e30613|W||✦|Reims
Montpellier Orange|Montpellier|#002b5c|#f58220||✦|Montpellier
Auxerre Blanc|Auxerre|W|#0055a4||✦|Auxerre
Anjou Noir|Angers|K|W|stripes|✦|Angers
Le Havre Ciel|Le Havre|#87ceeb|#002b5c|halves|⚓|Le Havre
Forez Vert|Saint-Étienne|#00a650|W||✦|St-Étienne
Lorient Orange|Lorient|#f58220|K||⚓|Lorient
Metz Grenat|Metz|#7a1e2b|W||✚|Metz
Bordeaux Marine|Bordeaux|#002b5c|W|chevron|⚓|Bordeaux
Paris Ciel|Paris|#9cc3e5|#1d2e5a||✦|Paris Ciel
Caen Rouge et Bleu|Caen|#002b5c|#e30613|stripes|✦|Caen
Guingamp Rouge et Noir|Guingamp|#e30613|K||✦|Guingamp
Troyes Bleu|Troyes|#004494|W||✦|Troyes
Auvergne Rouge|Clermont|#be1622|#002b5c||✦|Clermont
Ajaccio Rouge|Ajaccio|#e30613|W||✦|Ajaccio
Bastia Bleu|Bastia|#003da5|W||✦|Bastia
Sochaux Jaune|Sochaux|#ffd100|#003da5||♞|Sochaux
Grenoble Bleu|Grenoble|#003da5|W||✦|Grenoble
Picardie Blanc|Amiens|W|K||✦|Amiens
Laval Tango|Laval|#f58220|K||✦|Laval
Dunkerque Bleu|Dunkerque|#004494|W||⚓|Dunkerque
Béarn Jaune|Pau|#ffd100|#003da5||✦|Pau
Rouergue Rouge|Rodez|#e30613|#ffd100|halves|✦|Rodez
Annecy Rouge|Annecy|#e30613|W||✦|Annecy
Hainaut Rouge|Valenciennes|#e30613|W||✦|Valenciennes
Lorraine Rouge|Nancy|#e30613|W||✚|Nancy
Saint-Ouen Vert|Paris|#00843d|W||★|Saint-Ouen
Le Mans Rouge|Le Mans|#e30613|#ffd100||✦|Le Mans
`,
  NED: `
Eindhoven Rood|Eindhoven|#ed1c24|W|stripes|✦|Eindhoven
Amsterdam Rood-Wit|Amsterdam|W|#d2122e|band|✦|Amsterdam
Rotterdam Zuid|Rotterdam|#e30613|W|halves|✦|Rotterdam Zuid
Alkmaar Rood|Alkmaar|#db0021|W||✦|Alkmaar
Enschede Rood|Enschede|#e30613|W||♞|Enschede
Utrecht Rood|Utrecht|#e30613|W||✦|Utrecht
Friesland Blauw|Heerenveen|#0055a4|W|stripes|♥|Friesland
Nijmegen Rood-Groen|Nijmegen|#e30613|#00843d|halves|✦|Nijmegen
Deventer Geel-Rood|Deventer|#ffd100|#e30613|halves|✦|Deventer
Rotterdam Spangen|Rotterdam|#e30613|W|stripes|✦|Spangen
Groningen Groen|Groningen|#00843d|W||✦|Groningen
Sittard Geel-Groen|Sittard|#ffd100|#00843d||✦|Sittard
Almelo Zwart-Wit|Almelo|K|W|stripes|✦|Almelo
Zwolle Blauw|Zwolle|#0055a4|W||✦|Zwolle
Tilburg Rood-Wit-Blauw|Tilburg|#e30613|#0055a4|stripes|✦|Tilburg
Kralingen Rood-Zwart|Rotterdam|#e30613|K|stripes|✦|Kralingen
Breda Geel-Zwart|Breda|#ffd100|K||✦|Breda
Velsen Wit|Velsen|W|#0055a4||★|Velsen
Arnhem Geel-Zwart|Arnhem|#ffd100|K|stripes|✦|Arnhem
Volendam Oranje|Volendam|#f58220|W||✦|Volendam
Kerkrade Geel|Kerkrade|#ffd100|K||✦|Kerkrade
Leeuwarden Geel-Blauw|Leeuwarden|#ffd100|#0055a4|halves|✦|Leeuwarden
Den Haag Groen-Geel|Den Haag|#00843d|#ffd100|halves|✦|Den Haag
Den Bosch Blauw|Den Bosch|#0055a4|W||✦|Den Bosch
Doetinchem Blauw-Wit|Doetinchem|#0055a4|W|stripes|✦|Doetinchem
Dordrecht Rood|Dordrecht|#e30613|W||✦|Dordrecht
Drenthe Rood|Emmen|#e30613|W||✦|Emmen
Venlo Geel|Venlo|#ffd100|K||✦|Venlo
Helmond Oranje|Helmond|#f58220|K||✦|Helmond
Almere Rood|Almere|#e30613|K||✦|Almere
Maastricht Rood-Wit|Maastricht|#e30613|W||★|Maastricht
Eindhoven Blauw|Eindhoven|#0055a4|W|stripes|✦|EHV Blauw
Oss Rood|Oss|#e30613|W||✦|Oss
Waalwijk Geel-Blauw|Waalwijk|#ffd100|#0055a4||✦|Waalwijk
Haarlem Rood|Haarlem|#e30613|W||✦|Haarlem
Katwijk Blauw|Katwijk|#0055a4|W||✦|Katwijk
Spakenburg Rood|Spakenburg|#e30613|W||✦|Spakenburg
Apeldoorn Groen|Apeldoorn|#00843d|W||✦|Apeldoorn
`,
  POR: `
Lisboa Encarnado|Lisboa|#e30613|W||✦|Encarnado
Porto Azul e Branco|Porto|#003893|W|stripes|✦|Porto
Lisboa Verde e Branco|Lisboa|#00843d|W|hoops|♛|Lisboa Verde
Braga Vermelho|Braga|#e30613|W||♜|Braga
Guimarães Branco|Guimarães|W|K||♜|Guimarães
Famalicão Azul|Famalicão|#003da5|W||✦|Famalicão
Barcelos Vermelho|Barcelos|#e30613|#003da5||✦|Barcelos
Vila do Conde Verde|Vila do Conde|#00843d|W|stripes|✦|Vila do Conde
Moreira Verde|Moreira de Cónegos|#00843d|W||✦|Moreira
Estoril Amarelo|Estoril|#ffd100|#003da5|stripes|✦|Estoril
Pina Manique Preto|Lisboa|K|W||✦|Pina Manique
Arouca Amarelo|Arouca|#ffd100|#003da5||✦|Arouca
Açores Vermelho|Ponta Delgada|#e30613|W||✦|Açores
Madeira Alvinegro|Funchal|K|W|stripes|✦|Madeira
Amadora Tricolor|Amadora|#e30613|#00843d|stripes|★|Amadora
Porto Xadrez|Porto|K|W|quarters|✦|Xadrez
Aves Vermelho|Vila das Aves|#e30613|W||✦|Vila das Aves
Tondela Verde-Amarelo|Tondela|#00843d|#ffd100|stripes|✦|Tondela
Alverca Vermelho|Alverca|#e30613|W||✦|Alverca
Funchal Verde-Rubro|Funchal|#00843d|#e30613|stripes|✦|Funchal
Chaves Azul-Grená|Chaves|#003da5|#7a1e2b|stripes|✦|Chaves
Coimbra Negro|Coimbra|K|W||✦|Coimbra
Vizela Azul|Vizela|#003da5|W||✦|Vizela
Algarve Alvinegro|Portimão|K|W|stripes|✦|Portimão
Faro Branco|Faro|W|K||✦|Faro
Matosinhos Vermelho-Branco|Matosinhos|#e30613|W|stripes|✦|Matosinhos
Penafiel Vermelho|Penafiel|#e30613|K||✦|Penafiel
Feira Azul|Santa Maria da Feira|#003da5|W||✦|Feira
Restelo Azul|Lisboa|#003da5|W||✚|Restelo
Paços Amarelo|Paços de Ferreira|#ffd100|#00843d||✦|Paços
Oliveira Alvinegro|Oliveira de Azeméis|K|W|stripes|✦|Oliveira
Torres Vedras Azul|Torres Vedras|#003da5|W||✦|Torres Vedras
Leiria Alvinegro|Leiria|K|W||✦|Leiria
Póvoa Alvinegro|Póvoa de Varzim|K|W|stripes|⚓|Póvoa
Setúbal Verde-Branco|Setúbal|#00843d|W|stripes|✦|Setúbal
Olhão Vermelho-Preto|Olhão|#e30613|K||✦|Olhão
Aveiro Auri-negro|Aveiro|#ffd100|K|stripes|✦|Aveiro
`,
  BEL: `
Brugge Blauw-Zwart|Brugge|#0055a4|K|stripes|✦|Brugge
Brussel Paars-Wit|Brussel|#4f2683|W||✦|Brussel
Saint-Gilles Geel-Blauw|Brussel|#ffd100|#0055a4||✦|Saint-Gilles
Limburg Blauw|Genk|#0055a4|W||✦|Genk
Antwerpen Rood-Wit|Antwerpen|#e30613|W||✦|Antwerpen
Gent Blauw-Wit|Gent|#0055a4|W||✦|Gent
Liège Rouge|Liège|#e30613|W||✦|Liège
Mechelen Geel-Rood|Mechelen|#ffd100|#e30613|stripes|✦|Mechelen
Brugge Groen-Zwart|Brugge|#00843d|K|stripes|✦|Brugge Groen
Westerlo Geel-Blauw|Westerlo|#ffd100|#0055a4||✦|Westerlo
Leuven Wit-Groen|Leuven|W|#00843d||✦|Leuven
Charleroi Noir-Blanc|Charleroi|K|W|stripes|✦|Charleroi
Sint-Truiden Geel|Sint-Truiden|#ffd100|#0055a4||✦|Sint-Truiden
Denderleeuw Rood|Denderleeuw|#e30613|K||✦|Denderleeuw
Waregem Rood-Groen|Waregem|#e30613|#00843d|halves|✦|Waregem
La Louvière Vert|La Louvière|#00843d|W||✦|La Louvière
Kortrijk Rood|Kortrijk|#e30613|W||✦|Kortrijk
Kiel Paars|Antwerpen|#4f2683|W||✦|Kiel
Eupen Zwart-Wit|Eupen|K|W||✦|Eupen
Lommel Groen|Lommel|#00843d|W||✦|Lommel
Lokeren Wit-Zwart|Lokeren|W|K||✦|Lokeren
Beveren Geel-Blauw|Beveren|#ffd100|#0055a4||✦|Beveren
Lier Geel-Zwart|Lier|#ffd100|K||✦|Lier
Molenbeek Rood-Wit|Brussel|#e30613|W||✦|Molenbeek
Seraing Rouge|Seraing|#e30613|K||✦|Seraing
Maasmechelen Geel|Maasmechelen|#ffd100|K||✦|Maasmechelen
Boussu Bleu|Boussu|#0055a4|W||✦|Boussu
Deinze Rood|Deinze|#e30613|K||✦|Deinze
Mouscron Rouge|Mouscron|#e30613|#0055a4||✦|Mouscron
Oostende Rood-Groen|Oostende|#e30613|#00843d||⚓|Oostende
Gaume Vert|Virton|#00843d|W||✦|Virton
Tubize Rouge|Tubize|#e30613|W||✦|Tubize
Knokke Rood|Knokke|#e30613|W||✦|Knokke
Montignies Bleu|Charleroi|#0055a4|W||✦|Montignies
`,
  CZE: `
Letná Rudí|Praha|#7a1e2b|W||✦|Letná
Vršovice Červenobílí|Praha|#e30613|W|halves|★|Vršovice
Plzeň Modročervení|Plzeň|#003da5|#e30613|stripes|✦|Plzeň
Ostrava Modrobílí|Ostrava|#003da5|W||✦|Ostrava
Hradiště Modrobílí|Uherské Hradiště|#003da5|W||✦|Hradiště
Jablonec Zelenobílí|Jablonec|#00843d|W||✦|Jablonec
Liberec Modrobílí|Liberec|#003da5|W||✦|Liberec
Boleslav Zelenobílí|Mladá Boleslav|W|#00843d||✦|Boleslav
Olomouc Modrobílí|Olomouc|#003da5|W||✦|Olomouc
Hradec Černobílí|Hradec Králové|K|W|stripes|✦|Hradec
Vinohrady Zelenobílí|Praha|#00843d|W|stripes|✦|Vinohrady
Teplice Žlutomodří|Teplice|#ffd100|#003da5||✦|Teplice
Karviná Zelenočerní|Karviná|#00843d|K||✦|Karviná
Pardubice Červenobílí|Pardubice|#e30613|W||✦|Pardubice
Zlín Žlutomodří|Zlín|#ffd100|#003da5||✦|Zlín
Budějovice Modročerní|České Budějovice|#003da5|K||✦|Budějovice
Dejvice Žlutočervení|Praha|#ffd100|#7a1e2b||★|Dejvice
Brno Červenobílí|Brno|#e30613|W||✦|Brno
Opava Žlutomodří|Opava|#ffd100|#003da5||✦|Opava
Příbram Černobílí|Příbram|K|W||✦|Příbram
Jihlava Žlutomodří|Jihlava|#ffd100|#003da5||✦|Jihlava
Žižkov Bílí|Praha|W|#e30613||✦|Žižkov
Chrudim Červenobílí|Chrudim|#e30613|W||✦|Chrudim
Tábor Modrobílí|Tábor|#003da5|W||✦|Tábor
Prostějov Modrobílí|Prostějov|#003da5|W||✦|Prostějov
Vlašim Modrobílí|Vlašim|#003da5|W||✦|Vlašim
Líšeň Žlutomodří|Brno|#ffd100|#003da5||✦|Líšeň
Varnsdorf Modrobílí|Varnsdorf|#003da5|W||✦|Varnsdorf
Ústí Modrobílí|Ústí nad Labem|#003da5|W|stripes|✦|Ústí
Vyškov Modrobílí|Vyškov|#003da5|W||✦|Vyškov
Kroměříž Červenobílí|Kroměříž|#e30613|W||✦|Kroměříž
Třinec Modrobílí|Třinec|#003da5|W||✦|Třinec
`,
  TUR: `
İstanbul Sarı-Kırmızı|İstanbul|#a90432|#fdb912|halves|✦|Sarı-Kırmızı
Kadıköy Sarı-Lacivert|İstanbul|#ffed00|#002d72|stripes|✦|Kadıköy
Dolmabahçe Siyah-Beyaz|İstanbul|K|W|halves|★|Dolmabahçe
Trabzon Bordo-Mavi|Trabzon|#8b1e3f|#5bc2e7|stripes|✦|Trabzon
Başakşehir Turuncu|İstanbul|#f58220|#002d72||✦|Başakşehir
Güzelyalı Sarı-Kırmızı|İzmir|#ffd100|#e30613|halves|✦|Güzelyalı
Samsun Kırmızı-Beyaz|Samsun|#e30613|W||✦|Samsun
Eyüp Mor-Sarı|İstanbul|#5b2b83|#ffd100||✦|Eyüp
Haliç Lacivert-Beyaz|İstanbul|#002d72|W||⚓|Haliç
Konya Yeşil-Beyaz|Konya|#00843d|W|stripes|✦|Konya
Antalya Kırmızı-Beyaz|Antalya|#e30613|W||✦|Antalya
Alanya Turuncu-Yeşil|Alanya|#f58220|#00843d||✦|Alanya
Kayseri Sarı-Kırmızı|Kayseri|#ffd100|#e30613|stripes|✦|Kayseri
Gaziantep Kırmızı-Siyah|Gaziantep|#e30613|K|stripes|✦|Gaziantep
Rize Yeşil-Mavi|Rize|#00843d|#003da5|stripes|✦|Rize
Fatih Kırmızı-Siyah|İstanbul|#e30613|K||✦|Fatih
Kocaeli Yeşil-Siyah|İzmit|#00843d|K|stripes|✦|Kocaeli
Ankara Kırmızı-Siyah|Ankara|#e30613|K|halves|✦|Ankara Kırmızı
Sivas Kırmızı-Beyaz|Sivas|#e30613|W||✦|Sivas
Hatay Bordo-Beyaz|Hatay|#7a1e2b|W||✦|Hatay
Bodrum Yeşil-Beyaz|Bodrum|#00843d|W||✦|Bodrum
Ankara Sarı-Lacivert|Ankara|#ffd100|#002d72|stripes|✦|Ankara Sarı
Bursa Yeşil-Beyaz|Bursa|#00843d|W|stripes|♛|Bursa
Erzurum Mavi-Beyaz|Erzurum|#003da5|W||✦|Erzurum
Pendik Bordo-Beyaz|İstanbul|#7a1e2b|W||✦|Pendik
Bandırma Kırmızı-Beyaz|Bandırma|#e30613|W||✦|Bandırma
Manisa Siyah-Beyaz|Manisa|K|W||✦|Manisa
Sakarya Yeşil-Siyah|Adapazarı|#00843d|K|stripes|✦|Sakarya
Bolu Kırmızı-Beyaz|Bolu|#e30613|W||✦|Bolu
Diyarbakır Yeşil-Kırmızı|Diyarbakır|#00843d|#e30613||✦|Diyarbakır
Iğdır Mavi|Iğdır|#003da5|W||✦|Iğdır
Adana Mavi-Lacivert|Adana|#5bc2e7|#002d72|stripes|✦|Adana Mavi
Adana Turuncu-Beyaz|Adana|#f58220|W||✦|Adana Turuncu
Alsancak Siyah-Beyaz|İzmir|K|W|stripes|✦|Alsancak
Karşıyaka Yeşil-Kırmızı|İzmir|#00843d|#e30613|stripes|✦|Karşıyaka
Malatya Sarı-Kırmızı|Malatya|#ffd100|#e30613||✦|Malatya
Denizli Yeşil-Siyah|Denizli|#00843d|K||✦|Denizli
Eskişehir Kırmızı-Siyah|Eskişehir|#e30613|K|stripes|✦|Eskişehir
Ümraniye Kırmızı-Lacivert|İstanbul|#e30613|#002d72||✦|Ümraniye
`,
  NOR: `
Bodø Gul|Bodø|#ffe500|K||✦|Bodø
Trondheim Hvit-Svart|Trondheim|W|K||✦|Trondheim
Molde Blå|Molde|#003da5|W||✦|Molde
Bergen Rød|Bergen|#e30613|W||✦|Bergen
Stavanger Mørkblå|Stavanger|#002d72|W||✦|Stavanger
Oslo Blå-Rød|Oslo|#002d72|#e30613||✦|Oslo
Lillestrøm Gul-Svart|Lillestrøm|#ffe500|K||✦|Lillestrøm
Fredrikstad Hvit-Rød|Fredrikstad|W|#e30613||✦|Fredrikstad
Sarpsborg Blå|Sarpsborg|#003da5|W||✦|Sarpsborg
Tromsø Rød-Hvit|Tromsø|#e30613|W|stripes|✦|Tromsø
Drammen Blå|Drammen|#003da5|W||✦|Drammen
Sandefjord Blå-Hvit|Sandefjord|#003da5|W||✦|Sandefjord
Hamar Grønn|Hamar|#00843d|W||✦|Hamar
Oslo Svart|Oslo|K|W||✦|Oslo Svart
Kristiansund Blå|Kristiansund|#003da5|W||✦|Kristiansund
Haugesund Hvit|Haugesund|W|K||✦|Haugesund
Kristiansand Gul|Kristiansand|#ffe500|K||✦|Kristiansand
Skien Hvit|Skien|W|K||✦|Skien
Ålesund Oransje|Ålesund|#f58220|#003da5||✦|Ålesund
Oslo Rød|Oslo|#e30613|W||✦|Oslo Rød
Mjøndalen Brun|Mjøndalen|#6b4226|W||✦|Mjøndalen
Bærum Blå|Bærum|#003da5|W||✦|Bærum
Sogndal Svart-Hvit|Sogndal|K|W||✦|Sogndal
Ranheim Blå|Ranheim|#003da5|W||✦|Ranheim
Raufoss Blå|Raufoss|#003da5|W||✦|Raufoss
Kongsvinger Rød|Kongsvinger|#e30613|W||✦|Kongsvinger
Egersund Blå|Egersund|#003da5|W||✦|Egersund
Åsane Rød|Bergen|#e30613|W||✦|Åsane
Moss Gul|Moss|#ffe500|K||✦|Moss
Ulsteinvik Blå|Ulsteinvik|#003da5|W||✦|Ulsteinvik
Grimstad Gul|Grimstad|#ffe500|K||✦|Grimstad
Bryne Rød|Bryne|#e30613|W||✦|Bryne
`,
  GRE: `
Piraeus Erythrolefki|Piraeus|#e30613|W|stripes|✦|Piraeus
Athina Prasini|Athina|#00843d|W||♣|Athina Prasini
Athina Kitrinomavri|Athina|#ffd100|K||✦|Kitrinomavri
Thessaloniki Asprómavri|Thessaloniki|K|W|stripes|✦|Thessaloniki
Charilaou Kitrinomavri|Thessaloniki|#ffd100|K||✦|Charilaou
Tripoli Kitrinomple|Tripoli|#ffd100|#003da5||★|Tripoli
Kriti Asprómavri|Heraklion|K|W||✦|Kriti
Peristeri Kyanolefki|Athina|#003da5|W||✦|Peristeri
Volos Mple|Volos|#003da5|W||✦|Volos
Agrinio Kitrinomple|Agrinio|#ffd100|#003da5||✦|Agrinio
Livadeia Prasinolefki|Livadeia|#00843d|W||✦|Livadeia
Kifisia Lefki|Athina|W|#003da5||✦|Kifisia
Larissa Vyssini|Larissa|#7a1e2b|W||✦|Larissa
Serres Kokkinolefki|Serres|#e30613|W||✦|Serres
Lamia Kitrinoprasini|Lamia|#ffd100|#00843d||✦|Lamia
Nea Smyrni Kokkinomple|Athina|#e30613|#003da5|halves|✦|Nea Smyrni
Heraklion Kitrinomavri|Heraklion|#ffd100|K||✦|Heraklion
Kaftanzoglio Kyanolefki|Thessaloniki|#003da5|W||✦|Kaftanzoglio
Ioannina Kyanolefki|Ioannina|#003da5|W||✦|Ioannina
Kalamata Mavri|Kalamata|K|W||✦|Kalamata
Xanthi Asprómavri|Xanthi|K|W||✦|Xanthi
Veria Vyssini|Veria|#7a1e2b|W||✦|Veria
Kavala Mple|Kavala|#003da5|W||✦|Kavala
Drama Mavroprasini|Drama|K|#00843d||✦|Drama
Kerkyra Kyanolefki|Kerkyra|#003da5|W||✦|Kerkyra
Chania Kokkini|Chania|#e30613|W||✦|Chania
Egaleo Kyanolefki|Athina|#003da5|W||✦|Egaleo
Piraeus Kyanolefki|Piraeus|#003da5|W||✦|Piraeus Mple
Rizoupoli Kyanolefki|Athina|#003da5|W||✦|Rizoupoli
Volos Lefki|Volos|W|#003da5||✦|Volos Lefki
Trikala Kyanokitrini|Trikala|#003da5|#ffd100||✦|Trikala
Karditsa Galazia|Karditsa|#6cabdd|W||✦|Karditsa
Nikaia Kyanolefki|Piraeus|#003da5|W||✦|Nikaia
Kozani Kokkini|Kozani|#e30613|W||✦|Kozani
Rodos Kyanolefki|Rodos|#003da5|W||✦|Rodos
Patra Mavrokokkini|Patra|K|#e30613|stripes|✦|Patra
Kallithea Kitrini|Athina|#ffd100|#003da5||✦|Kallithea
Evosmos Kyanolefki|Thessaloniki|#003da5|W||✦|Evosmos
`,
  AUT: `
Salzburg Rot-Weiß|Salzburg|#e30613|W||✦|Salzburg
Graz Schwarz-Weiß|Graz|K|W|stripes|♛|Graz
Hütteldorf Grün-Weiß|Wien|#00843d|W||✦|Hütteldorf
Favoriten Violett|Wien|#5b2b83|W||✦|Favoriten
Linz Schwarz-Weiß|Linz|K|W|stripes|✦|Linz
Wolfsberg Schwarz-Weiß|Wolfsberg|K|W||✦|Wolfsberg
Hartberg Blau-Weiß|Hartberg|#003da5|W||✦|Hartberg
Linz Blau-Weiß|Linz|#003da5|W||✦|Linz Blau
Kärnten Violett|Klagenfurt|#5b2b83|W||✦|Klagenfurt
Altach Gelb-Schwarz|Altach|#ffd100|K||✦|Altach
Wattens Grün-Weiß|Wattens|#00843d|W||✦|Wattens
Innviertel Schwarz-Grün|Ried|K|#00843d||✦|Ried
Graz Rot-Weiß|Graz|#e30613|W||✦|Graz Rot
Mödling Rot-Schwarz|Mödling|#e30613|K||✦|Mödling
Lustenau Grün-Weiß|Lustenau|#00843d|W||✦|Lustenau
Floridsdorf Blau|Wien|#003da5|W||✦|Floridsdorf
Döbling Blau-Gelb|Wien|#003da5|#ffd100||✦|Döbling
St. Pölten Blau-Gelb|St. Pölten|#003da5|#ffd100||✦|St. Pölten
Kapfenberg Rot-Weiß|Kapfenberg|#e30613|W||✦|Kapfenberg
Amstetten Rot-Gelb|Amstetten|#e30613|#ffd100||✦|Amstetten
Horn Grün|Horn|#00843d|W||✦|Horn
Bregenz Blau-Weiß|Bregenz|#003da5|W||✦|Bregenz
Innsbruck Schwarz-Grün|Innsbruck|K|#00843d||✦|Innsbruck
Salzburg Violett|Salzburg|#5b2b83|W||✦|Salzburg Viol.
Leoben Schwarz-Weiß|Leoben|K|W||✦|Leoben
Hernals Schwarz-Weiß|Wien|K|W|hoops|✦|Hernals
Neustadt Blau-Weiß|Wiener Neustadt|#003da5|W||✦|Neustadt
Steyr Rot-Weiß|Steyr|#e30613|W||✦|Steyr
`,
  SCO: `
Glasgow Green|Glasgow|#018749|W|hoops|♣|Glasgow Green
Glasgow Blue|Glasgow|#1b458f|W||♛|Glasgow Blue
Gorgie Maroon|Edinburgh|#7a1e2b|W||♥|Gorgie
Leith Green|Edinburgh|#00843d|W||⚓|Leith
Aberdeen Red|Aberdeen|#e30613|W||✦|Aberdeen
Dundee Tangerine|Dundee|#f58220|K||✦|Dundee Orange
Dundee Navy|Dundee|#002d72|W||✦|Dundee Navy
Lanarkshire Amber|Motherwell|#f5a12d|#7a1e2b|band|✦|Motherwell
Ayrshire Blue|Kilmarnock|#003da5|W|stripes|✦|Kilmarnock
Paisley Black-White|Paisley|K|W|stripes|✦|Paisley
Perth Blue|Perth|#003da5|W||✦|Perth
Livingston Gold|Livingston|#ffd100|K||✦|Livingston
Dingwall Navy|Dingwall|#002d72|#e30613||✦|Dingwall
Firhill Red-Yellow|Glasgow|#e30613|#ffd100|halves|✦|Firhill
Fife Black-White|Dunfermline|K|W|stripes|✦|Dunfermline
Kirkcaldy Navy|Kirkcaldy|#002d72|W||✦|Kirkcaldy
Falkirk Navy|Falkirk|#002d72|W||✦|Falkirk
Highland Blue-Red|Inverness|#003da5|#e30613|stripes|✦|Inverness
Ayr White|Ayr|W|K||✦|Ayr
Hampden Hoops|Glasgow|K|W|hoops|✦|Hampden
Greenock Blue|Greenock|#003da5|W|hoops|✦|Greenock
Hamilton Red-White|Hamilton|#e30613|W|hoops|✦|Hamilton
Airdrie Red-White|Airdrie|W|#e30613|chevron|✦|Airdrie
Angus Maroon|Arbroath|#7a1e2b|W||✦|Arbroath
Dumfries Blue|Dumfries|#003da5|W||✦|Dumfries
Alloa Gold|Alloa|#ffd100|K|hoops|✦|Alloa
Cove Blue|Aberdeen|#003da5|W||✦|Cove
Montrose Blue|Montrose|#003da5|W||✦|Montrose
Kelty Black-White|Kelty|K|W|hoops|✦|Kelty
Larbert Maroon|Stenhousemuir|#7a1e2b|W||✦|Larbert
Buchan Blue|Peterhead|#003da5|W||✦|Peterhead
Methil Black-Gold|Methil|K|#ffd100|stripes|✦|Methil
Annan Black-Gold|Annan|K|#ffd100||✦|Annan
Clydeside White|Cumbernauld|W|#e30613||✦|Clydeside
Dumbarton Gold|Dumbarton|#ffd100|K||✦|Dumbarton
Edinburgh White|Edinburgh|W|K||✦|Edinburgh
Moray Black-White|Elgin|K|W|stripes|✦|Elgin
Forfar Navy|Forfar|#002d72|W||✦|Forfar
Stirling Red|Stirling|#e30613|W||✦|Stirling
Galloway Blue|Stranraer|#003da5|W||✦|Stranraer
Midlothian Red|Bonnyrigg|#e30613|W||✦|Bonnyrigg
Berwick Black-Gold|Berwick|K|#ffd100|stripes|✦|Berwick
`,
  POL: `
Warszawa Zielono-Biało|Warszawa|W|#00843d||✦|Warszawa
Poznań Niebiesko-Biali|Poznań|#003da5|W||✦|Poznań
Częstochowa Czerwono-Niebiescy|Częstochowa|#e30613|#003da5|halves|✦|Częstochowa
Białystok Żółto-Czerwoni|Białystok|#ffd100|#e30613|halves|✦|Białystok
Szczecin Granatowo-Bordowi|Szczecin|#002d72|#7a1e2b|stripes|✦|Szczecin
Zabrze Biało-Niebiescy|Zabrze|W|#003da5||✦|Zabrze
Kraków Pasy|Kraków|#e30613|W|stripes|✦|Kraków Pasy
Kraków Gwiazda|Kraków|#e30613|W||★|Kraków Gwiazda
Łódź Czerwoni|Łódź|#e30613|W||✦|Łódź Czerwoni
Łódź Biało-Czerwoni|Łódź|W|#e30613|band|✦|Łódź Biali
Wrocław Zielono-Biało-Czerwoni|Wrocław|#00843d|W||✦|Wrocław
Gdańsk Biało-Zieloni|Gdańsk|#00843d|W|stripes|✦|Gdańsk
Gdynia Żółto-Niebiescy|Gdynia|#ffd100|#003da5||⚓|Gdynia
Lubin Pomarańczowi|Lubin|#f58220|#00843d||✦|Lubin
Gliwice Niebiesko-Czerwoni|Gliwice|#003da5|#e30613||✦|Gliwice
Kielce Żółto-Czerwoni|Kielce|#ffd100|#e30613||✦|Kielce
Lublin Żółto-Niebiescy|Lublin|#ffd100|#003da5||✦|Lublin
Katowice Zielono-Żółci|Katowice|#00843d|#ffd100||✦|Katowice
Radom Zieloni|Radom|#00843d|W||✦|Radom
Niepołomice Żółto-Zieloni|Niepołomice|#ffd100|#00843d||✦|Niepołomice
Mielec Biało-Niebiescy|Mielec|W|#003da5||✦|Mielec
Chorzów Niebiescy|Chorzów|#003da5|W||✦|Chorzów
Muranów Czarni|Warszawa|K|W||✦|Muranów
Płock Niebiesko-Biali|Płock|#003da5|W||✦|Płock
Nieciecza Pomarańczowi|Nieciecza|#f58220|K||✦|Nieciecza
Opole Niebiesko-Czerwoni|Opole|#003da5|#e30613||✦|Opole
Tychy Zielono-Czarni|Tychy|#00843d|K||✦|Tychy
Legnica Zieloni|Legnica|#00843d|#e30613||✦|Legnica
Sosnowiec Zieloni|Sosnowiec|#00843d|W||✦|Sosnowiec
Rzeszów Niebiescy|Rzeszów|#003da5|W||✦|Rzeszów
Pruszków Żółto-Czerwoni|Pruszków|#ffd100|#e30613||✦|Pruszków
Głogów Pomarańczowo-Czarni|Głogów|#f58220|K||✦|Głogów
Poznań Zieloni|Poznań|#00843d|W||✦|Poznań Zieloni
Łęczna Zielono-Czarni|Łęczna|#00843d|K||✦|Łęczna
Suwałki Biało-Niebiescy|Suwałki|W|#003da5||✦|Suwałki
Grudziądz Biało-Zieloni|Grudziądz|W|#00843d||✦|Grudziądz
`,
};

function colour(v: string): string {
  return COLOURS[v] ?? v.toLowerCase();
}

const PATTERNS: BadgePattern[] = ['plain', 'stripes', 'hoops', 'halves', 'sash', 'quarters', 'cross', 'band', 'chevron'];

function parse(text: string): RealClub[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [name, town, primary, secondary, pattern, icon, short] = line.split('|').map((f) => f.trim());
      return {
        name,
        town,
        short: short || (town.length <= 14 ? town : name.slice(0, 14)),
        kit: { primary: colour(primary), secondary: colour(secondary) },
        pattern: PATTERNS.includes(pattern as BadgePattern) ? (pattern as BadgePattern) : 'plain',
        // A plain star on every small club would look samey: leave those to chance.
        icon: icon && icon !== '✦' ? icon : null,
      };
    });
}

const cache: Partial<Record<NationId, RealClub[]>> = {};

/** The nation's look-alike clubs, biggest first. */
export function realClubs(nation: NationId): RealClub[] {
  return (cache[nation] ??= parse(LISTS[nation] ?? ''));
}

/** The look-alike crest: the club's pattern and symbol (a random one where it has none) on the given shape. */
export function realBadge(club: RealClub, shape: Badge['shape'], randomIcon: string): Badge {
  return { shape, icon: club.icon ?? randomIcon, pattern: club.pattern };
}
