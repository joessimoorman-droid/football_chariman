import type { NationId } from './types';
import type { Rng } from './rng';

// Name pools for towns and clubs (and, before personNames.ts, for people). Towns are built from
// syllables so they read as local without naming real places.

interface NamePool {
  first: string[];
  last: string[];
  townStart: string[];
  townEnd: string[];
  /** {T} is replaced by the town. */
  clubPatterns: string[];
}

export const NAME_POOLS: Record<NationId, NamePool> = {
  ENG: {
    first: ['Oliver', 'Harry', 'Jack', 'George', 'Charlie', 'Alfie', 'Freddie', 'Archie', 'Theo', 'Leo', 'Oscar', 'Callum', 'Ryan', 'Lewis', 'Kieran', 'Jordan', 'Danny', 'Tom', 'Sam', 'Ben', 'Joe', 'Max', 'Reece', 'Connor', 'Jamie', 'Kyle', 'Liam', 'Nathan', 'Owen', 'Dominic'],
    last: ['Ashworth', 'Bramley', 'Carver', 'Dunmore', 'Ellison', 'Fenwick', 'Garside', 'Holloway', 'Ingram', 'Jessop', 'Kettering', 'Lockwood', 'Marlow', 'Nettleton', 'Oakes', 'Pickering', 'Quarrie', 'Radcliffe', 'Sutcliffe', 'Thwaite', 'Underwood', 'Varley', 'Whitlock', 'Yardley', 'Ackroyd', 'Barraclough', 'Cotterill', 'Dyson', 'Hebden', 'Moorcroft'],
    townStart: ['Ash', 'Brack', 'Cold', 'Dray', 'Elm', 'Fern', 'Gor', 'Hal', 'Ivy', 'Kel', 'Lark', 'Marsh', 'Nether', 'Oak', 'Pell', 'Rook', 'Sax', 'Thorn', 'Wick', 'Yarn', 'Brin', 'Cran', 'Hemp', 'Stock'],
    townEnd: ['bury', 'ford', 'ham', 'ley', 'mouth', 'ton', 'wick', 'field', 'bridge', 'stead', 'borough', 'well', 'den', 'combe', 'thorpe', 'by'],
    clubPatterns: ['{T} United', '{T} Town', '{T} City', '{T} Rovers', '{T} Athletic', '{T} Wanderers', '{T} Albion', '{T} FC', '{T} Borough', '{T} Rangers', 'AFC {T}', '{T} County'],
  },
  ESP: {
    first: ['Alejandro', 'Pablo', 'Hugo', 'Álvaro', 'Diego', 'Javier', 'Adrián', 'Sergio', 'Iker', 'Mario', 'Rubén', 'Marcos', 'Raúl', 'Iván', 'Óscar', 'Víctor', 'Jorge', 'Carlos', 'Daniel', 'Manuel', 'Gonzalo', 'Unai', 'Aitor', 'Nacho', 'Borja', 'Íñigo', 'Fermín', 'Andrés', 'Samuel', 'Bruno'],
    last: ['Albarrán', 'Benítez', 'Cabrera', 'Domínguez', 'Escudero', 'Fuentes', 'Garrido', 'Herrera', 'Iglesias', 'Jiménez', 'Lozano', 'Montero', 'Navarro', 'Ortega', 'Pastor', 'Quintana', 'Robles', 'Salcedo', 'Toledano', 'Urrutia', 'Vidal', 'Zamora', 'Arrieta', 'Bermejo', 'Carmona', 'Delgado', 'Echeverría', 'Galindo', 'Medina', 'Villalba'],
    townStart: ['Alba', 'Bena', 'Cala', 'Villa', 'Monte', 'Torre', 'Riba', 'Sala', 'Puerto', 'Vega', 'Campo', 'Castro', 'Fuente', 'Mira', 'Peña', 'Valde', 'Orce', 'Zarza'],
    townEnd: ['rrubia', 'llana', 'mar', 'del Río', 'seca', 'verde', 'nueva', 'blanca', 'lejo', 'rosa', 'zuela', 'dor', 'monte', 'larga'],
    clubPatterns: ['CD {T}', 'UD {T}', 'CF {T}', 'SD {T}', 'Atlético {T}', 'Racing {T}', 'Deportivo {T}', 'Real {T}', '{T} CF', 'Club {T}', 'Unión {T}'],
  },
  GER: {
    first: ['Lukas', 'Jonas', 'Leon', 'Finn', 'Paul', 'Felix', 'Max', 'Niklas', 'Tim', 'Jan', 'Moritz', 'Florian', 'Tobias', 'Julian', 'Simon', 'Fabian', 'Kevin', 'Dennis', 'Marvin', 'Sebastian', 'Matthias', 'Lars', 'Henrik', 'Benedikt', 'Malte', 'Philipp', 'Erik', 'Kai', 'Timo', 'Hannes'],
    last: ['Achterberg', 'Brenner', 'Dietrich', 'Ebersbach', 'Falkner', 'Gerstner', 'Hollerbach', 'Imhoff', 'Jungwirth', 'Kessler', 'Lindemann', 'Mertens', 'Neubauer', 'Oberholz', 'Pfeiffer', 'Reinholt', 'Scheller', 'Trautmann', 'Ullrich', 'Vogler', 'Wendland', 'Zimmerle', 'Brandauer', 'Eckhardt', 'Hagedorn', 'Kranich', 'Lohmeier', 'Rautenberg', 'Steinkamp', 'Wolters'],
    townStart: ['Alt', 'Bergh', 'Dorn', 'Eichen', 'Falken', 'Grün', 'Hohen', 'Kirch', 'Linden', 'Moos', 'Neu', 'Ober', 'Rosen', 'Stein', 'Tann', 'Wald', 'Weiden', 'Birken'],
    townEnd: ['dorf', 'bach', 'berg', 'feld', 'hausen', 'heim', 'stadt', 'burg', 'au', 'thal', 'brück', 'hagen', 'ingen', 'rode'],
    clubPatterns: ['FC {T}', 'SV {T}', 'VfB {T}', 'TSV {T}', 'SC {T}', '1. FC {T}', 'VfL {T}', 'SpVgg {T}', 'Eintracht {T}', 'Borussia {T}', 'FSV {T}', 'TuS {T}'],
  },
  ITA: {
    first: ['Lorenzo', 'Matteo', 'Alessandro', 'Davide', 'Federico', 'Riccardo', 'Gabriele', 'Tommaso', 'Andrea', 'Marco', 'Simone', 'Luca', 'Nicolò', 'Pietro', 'Giacomo', 'Stefano', 'Daniele', 'Fabio', 'Emanuele', 'Antonio', 'Salvatore', 'Vincenzo', 'Gianluca', 'Mattia', 'Edoardo', 'Filippo', 'Cristian', 'Raffaele', 'Ivan', 'Dario'],
    last: ['Albertini', 'Bellandi', 'Caruso', 'Donadoni', 'Esposito', 'Ferrandi', 'Galletti', 'Iacobelli', 'Lombardo', 'Marchetti', 'Nardini', 'Orsolini', 'Palladino', 'Quaranta', 'Rinaldi', 'Santoro', 'Tedeschi', 'Ugolini', 'Valentini', 'Zanetto', 'Barbieri', 'Colombo', 'De Santis', 'Fabbri', 'Gentile', 'Martelli', 'Pellegrini', 'Rossetti', 'Sartori', 'Vitale'],
    townStart: ['Borgo', 'Castel', 'Monte', 'Poggio', 'Rocca', 'San Vito', 'Santa Rita', 'Villa', 'Porto', 'Torre', 'Colle', 'Valle', 'Ponte', 'Lago'],
    townEnd: [' Alto', ' Basso', ' Nuovo', 'franco', 'verde', 'lungo', ' Marina', 'fiore', ' di Sotto', 'bello', 'rosso', 'chiaro'],
    clubPatterns: ['US {T}', 'AC {T}', 'AS {T}', 'SS {T}', '{T} Calcio', 'Virtus {T}', 'Polisportiva {T}', 'Sporting {T}', 'Real {T}', 'FC {T}'],
  },
  FRA: {
    first: ['Lucas', 'Hugo', 'Louis', 'Gabriel', 'Arthur', 'Jules', 'Raphaël', 'Mathis', 'Nathan', 'Théo', 'Maxime', 'Antoine', 'Clément', 'Romain', 'Quentin', 'Baptiste', 'Florian', 'Kylian', 'Yanis', 'Rayan', 'Mehdi', 'Bastien', 'Valentin', 'Corentin', 'Thibault', 'Loïc', 'Damien', 'Adrien', 'Sacha', 'Enzo'],
    last: ['Arnaud', 'Bertrand', 'Chevalier', 'Delacroix', 'Escoffier', 'Fournier', 'Garnier', 'Hébert', 'Jacquet', 'Lacombe', 'Marchand', 'Navarre', 'Olivier', 'Perrin', 'Rousseau', 'Saunier', 'Tessier', 'Vasseur', 'Bouvier', 'Charpentier', 'Dumoulin', 'Fabre', 'Lemaire', 'Morel', 'Picard', 'Renaud', 'Thibaut', 'Vidal', 'Barbier', 'Collin'],
    townStart: ['Saint-Aubin', 'Mont', 'Beau', 'Ville', 'Roche', 'Château', 'Bourg', 'Fontaine', 'Pont', 'Clair', 'Val', 'Mar'],
    townEnd: ['-sur-Lys', 'lieu', 'fort', 'mont', 'neuve', 'ville', 'bois', '-les-Pins', 'vert', 'sac', 'court', 'ac'],
    clubPatterns: ['FC {T}', 'AS {T}', 'Stade {T}', 'Olympique {T}', 'US {T}', 'SC {T}', 'Racing {T}', 'AC {T}', 'ES {T}', 'Union {T}'],
  },
  NED: {
    first: ['Daan', 'Sem', 'Luuk', 'Bram', 'Jesse', 'Thijs', 'Milan', 'Ruben', 'Stijn', 'Jens', 'Sander', 'Niels', 'Bas', 'Joris', 'Wout', 'Koen', 'Tim', 'Rick', 'Dirk', 'Joost', 'Teun', 'Gijs', 'Mats', 'Floris', 'Lars', 'Pim', 'Jelle', 'Wessel', 'Siem', 'Tygo'],
    last: ['Achterhof', 'Bakker', 'de Boer', 'van Dam', 'Everaars', 'de Graaf', 'Hoekstra', 'Jansma', 'Kuipers', 'van Leeuwen', 'Meijer', 'Noordam', 'Oosterhuis', 'Postma', 'de Ruiter', 'Schouten', 'Terpstra', 'van Veen', 'Westerhof', 'Zijlstra', 'Brouwer', 'Dijkman', 'Groeneveld', 'Hendriks', 'Kramer', 'Molenaar', 'Ruijter', 'Smit', 'Visser', 'Wijnands'],
    townStart: ['Wester', 'Ooster', 'Noord', 'Zuider', 'Hoog', 'Laag', 'Klein', 'Groot', 'Nieuw', 'Oud', 'Bree', 'Ven'],
    townEnd: ['veen', 'dam', 'dijk', 'horst', 'wolde', 'hoven', 'broek', 'meer', 'zand', 'beek', 'loo', 'haven'],
    clubPatterns: ['FC {T}', 'SC {T}', 'VV {T}', 'SV {T}', '{T} Boys', 'Go Forward {T}', 'Quick {T}', 'Sparta {T}', 'Excelsior {T}', 'HSV {T}'],
  },
  POR: {
    first: ['Tiago', 'Rodrigo', 'Gonçalo', 'Duarte', 'Martim', 'Francisco', 'Afonso', 'Tomás', 'Diogo', 'João', 'Rafael', 'Miguel', 'Bernardo', 'Rúben', 'Nuno', 'Vasco', 'Hélder', 'Fábio', 'Sérgio', 'Pedro', 'André', 'Ricardo', 'Hugo', 'Leandro', 'Vítor', 'Luís', 'Simão', 'Salvador', 'Gil', 'Renato'],
    last: ['Almeida', 'Barros', 'Cardoso', 'Duarte', 'Esteves', 'Figueira', 'Gouveia', 'Henriques', 'Lacerda', 'Magalhães', 'Neves', 'Oliveira', 'Pacheco', 'Quaresma', 'Rebelo', 'Sequeira', 'Teixeira', 'Valadares', 'Xavier', 'Bettencourt', 'Coutinho', 'Fonseca', 'Lopes', 'Machado', 'Moreira', 'Pinheiro', 'Rocha', 'Sarmento', 'Tavares', 'Vieira'],
    townStart: ['Vila', 'Porto', 'Santa', 'São', 'Monte', 'Ribeira', 'Torre', 'Campo', 'Quinta', 'Serra', 'Castelo', 'Ponte'],
    townEnd: [' Nova', ' Velha', ' do Mar', ' da Serra', ' Alta', ' Verde', ' do Sul', 'mar', ' Branca', ' das Flores', ' do Rio', ' Real'],
    clubPatterns: ['SC {T}', 'CD {T}', 'GD {T}', 'FC {T}', 'Sporting {T}', 'Atlético {T}', 'União {T}', 'Académico {T}', 'Desportivo {T}', 'CF {T}'],
  },
  BEL: {
    first: ['Arne', 'Wout', 'Jelle', 'Pieter', 'Senne', 'Mathis', 'Noah', 'Lucas', 'Robbe', 'Brecht', 'Maxime', 'Thomas', 'Kobe', 'Tibo', 'Jonas', 'Cédric', 'Nicolas', 'Florent', 'Mehdi', 'Siebe', 'Lander', 'Ruben', 'Aaron', 'Victor', 'Louis', 'Milan', 'Hannes', 'Jordy', 'Kenzo', 'Ilias'],
    last: ['Claes', 'De Smet', 'Goossens', 'Hermans', 'Janssens', 'Lambrecht', 'Maes', 'Peeters', 'Rombouts', 'Segers', 'Van Acker', 'Verbeke', 'Willems', 'Dubois', 'Lambert', 'Martin', 'Leclercq', 'Mertens', 'Nijs', 'Pauwels', 'Renard', 'Simons', 'Thys', 'Van Damme', 'Wouters', 'Bogaert', 'Coppens', 'Delvaux', 'François', 'Hendrickx'],
    townStart: ['Sint-Pieters', 'Oost', 'West', 'Hoog', 'Neer', 'Beau', 'Mont', 'Ver', 'Kort', 'Lange'],
    townEnd: ['kerke', 'gem', 'hout', 'dael', 'zele', 'rode', 'mont', 'fontaine', 'velde', 'beke', 'veld', 'ville'],
    clubPatterns: ['KV {T}', 'RFC {T}', 'KSV {T}', 'Royal {T}', 'SK {T}', 'FC {T}', 'KFC {T}', 'RC {T}', 'Sporting {T}', 'Excelsior {T}'],
  },
  CZE: {
    first: ['Jakub', 'Tomáš', 'Lukáš', 'Ondřej', 'Martin', 'Jan', 'Petr', 'David', 'Adam', 'Matěj', 'Vojtěch', 'Filip', 'Michal', 'Dominik', 'Marek', 'Pavel', 'Jiří', 'Daniel', 'Šimon', 'Václav'],
    last: ['Dvořák', 'Novotný', 'Procházka', 'Kučera', 'Veselý', 'Horák', 'Němec', 'Pokorný', 'Marek', 'Pospíšil', 'Hájek', 'Král', 'Jelínek', 'Růžička', 'Beneš', 'Fiala', 'Sedláček', 'Doležal', 'Zeman', 'Kolář'],
    townStart: ['Horní', 'Dolní', 'Nové', 'Staré', 'Vel', 'Kamen', 'Lip', 'Bor', 'Hrad', 'Brez', 'Dub', 'Mlad', 'Vys', 'Hor'],
    townEnd: ['ice', 'ov', 'any', 'ín', 'ec', 'ná', 'ovice', 'ešov', 'any nad Lesem', 'ník', 'ava', 'ín Hora'],
    clubPatterns: ['FK {T}', 'SK {T}', 'TJ {T}', 'FC {T}', 'Slavoj {T}', 'Sokol {T}', 'Viktorie {T}', 'Baník {T}', 'Jiskra {T}', 'MFK {T}'],
  },
  TUR: {
    first: ['Emre', 'Burak', 'Mert', 'Kerem', 'Arda', 'Yusuf', 'Ömer', 'Can', 'Oğuz', 'Barış', 'Selim', 'Kaan', 'Furkan', 'Berk', 'Enes', 'Hakan', 'Serkan', 'Tolga', 'Volkan', 'Umut'],
    last: ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özdemir', 'Polat', 'Erdem', 'Güneş'],
    townStart: ['Kara', 'Ak', 'Yeşil', 'Göl', 'Dere', 'Taş', 'Çam', 'Ilı', 'Kızıl', 'Bey', 'Sarı', 'Gök', 'Deniz', 'Yeni'],
    townEnd: ['köy', 'ova', 'dağ', 'pınar', 'kent', 'yurt', 'hisar', 'şehir', 'su', 'kaya', 'tepe', 'bağ'],
    clubPatterns: ['{T}spor', '{T} Spor Kulübü', '{T} Belediyespor', '{T} Gençlik', '{T} İdmanyurdu', '{T} Gücü', '{T} FK', 'Yeni {T}spor', '{T} Ekspres', '{T} Yıldızspor'],
  },
  NOR: {
    first: ['Jonas', 'Magnus', 'Sander', 'Henrik', 'Emil', 'Kristian', 'Martin', 'Andreas', 'Ola', 'Eirik', 'Sindre', 'Håkon', 'Torbjørn', 'Fredrik', 'Vegard', 'Sivert', 'Mathias', 'Lars', 'Even', 'Tobias'],
    last: ['Hansen', 'Johansen', 'Olsen', 'Larsen', 'Andersen', 'Pedersen', 'Nilsen', 'Kristiansen', 'Berg', 'Haugen', 'Hagen', 'Bakken', 'Solberg', 'Lunde', 'Strand', 'Moen', 'Eide', 'Dahl', 'Lie', 'Aas'],
    townStart: ['Sjø', 'Fjell', 'Bjør', 'Ås', 'Lund', 'Vik', 'Strand', 'Holm', 'Dal', 'Skog', 'Elve', 'Nord', 'Sør', 'Øst'],
    townEnd: ['vik', 'heim', 'dal', 'nes', 'sund', 'fjord', 'stad', 'vang', 'berg', 'øy', 'haug', 'bø'],
    clubPatterns: ['{T} IL', '{T} FK', '{T} BK', 'IF {T}', '{T} SK', 'Sportsklubben {T}', '{T} Fotball', 'Ballklubben {T}', 'Idrettslaget {T}', '{T} Ballklubb'],
  },
  GRE: {
    first: ['Giorgos', 'Dimitris', 'Kostas', 'Nikos', 'Giannis', 'Christos', 'Panagiotis', 'Vasilis', 'Thanasis', 'Michalis', 'Stelios', 'Alexandros', 'Petros', 'Andreas', 'Lefteris', 'Manolis', 'Spyros', 'Sotiris', 'Antonis', 'Ilias'],
    last: ['Papadopoulos', 'Georgiou', 'Nikolaidis', 'Ioannou', 'Karagiannis', 'Vlachos', 'Papageorgiou', 'Oikonomou', 'Makris', 'Antoniou', 'Pappas', 'Dimitriou', 'Christodoulou', 'Konstantinidis', 'Lazaridis', 'Theodorou', 'Athanasiou', 'Panagiotou', 'Kyriakou', 'Stavrou'],
    townStart: ['Neo', 'Palaio', 'Ano', 'Kato', 'Agia', 'Kali', 'Melo', 'Leuko', 'Platano', 'Elaio', 'Kastro', 'Mavro'],
    townEnd: ['chori', 'polis', 'kastro', 'nisi', 'limani', 'vouno', 'kampos', 'pyrgos', 'rema', 'pigi', 'thea', 'gialos'],
    clubPatterns: ['AO {T}', 'PAS {T}', 'Asteras {T}', 'AE {T}', 'Atromitos {T}', 'Panathlitikos {T}', 'Iraklis {T}', 'Thyella {T}', 'Doxa {T}', 'Aris {T}'],
  },
  AUT: {
    first: ['Lukas', 'David', 'Simon', 'Florian', 'Tobias', 'Fabian', 'Philipp', 'Stefan', 'Michael', 'Thomas', 'Christoph', 'Dominik', 'Patrick', 'Manuel', 'Julian', 'Matthias', 'Andreas', 'Raphael', 'Markus', 'Sebastian'],
    last: ['Gruber', 'Huber', 'Bauer', 'Wagner', 'Pichler', 'Steiner', 'Moser', 'Mayer', 'Hofer', 'Leitner', 'Berger', 'Fuchs', 'Eder', 'Fischer', 'Schmid', 'Winkler', 'Weber', 'Schwarz', 'Maier', 'Reiter'],
    townStart: ['Sankt Jo', 'Alm', 'Bad Ried', 'Ebers', 'Gries', 'Hall', 'Kirch', 'Lang', 'Matt', 'Ober', 'Raab', 'Stein', 'Unter', 'Wald'],
    townEnd: ['ach', 'au', 'dorf', 'egg', 'kirchen', 'brunn', 'stein', 'tal', 'hof', 'berg', 'wang', 'feld'],
    clubPatterns: ['SV {T}', 'SK {T}', 'FC {T}', 'ASK {T}', 'USV {T}', 'SC {T}', 'Union {T}', 'ATSV {T}', 'FAC {T}', 'Admira {T}'],
  },
  SCO: {
    first: ['Callum', 'Ross', 'Euan', 'Fraser', 'Lewis', 'Jamie', 'Craig', 'Scott', 'Kyle', 'Liam', 'Ryan', 'Andrew', 'Stuart', 'Gregor', 'Ewan', 'Hamish', 'Calum', 'Darren', 'Murray', 'Blair'],
    last: ['MacLeod', 'Fraser', 'Stewart', 'Campbell', 'Ross', 'Murray', 'MacDonald', 'Robertson', 'Paterson', 'Reid', 'Cameron', 'Sinclair', 'Duncan', 'Grant', 'McKenzie', 'Henderson', 'Ferguson', 'Kerr', 'Drummond', 'Lindsay'],
    townStart: ['Kil', 'Auch', 'Glen', 'Strath', 'Inver', 'Dun', 'Bal', 'Kin', 'Aber', 'Loch', 'Craig', 'Pit'],
    townEnd: ['muir', 'ross', 'more', 'lochy', 'ness', 'burn', 'kirk', 'brae', 'haven', 'ford', 'garry', 'alloch'],
    clubPatterns: ['{T} FC', '{T} Thistle', '{T} Athletic', '{T} Rovers', '{T} United', '{T} Academicals', '{T} Victoria', '{T} Albion', '{T} Rangers', '{T} Star'],
  },
  POL: {
    first: ['Jakub', 'Kacper', 'Szymon', 'Mateusz', 'Bartosz', 'Michał', 'Kamil', 'Piotr', 'Paweł', 'Tomasz', 'Łukasz', 'Krzysztof', 'Wojciech', 'Dawid', 'Adrian', 'Patryk', 'Maciej', 'Damian', 'Sebastian', 'Marcin'],
    last: ['Nowak', 'Kowalczyk', 'Wiśniewski', 'Wójcik', 'Kamiński', 'Lewandowicz', 'Zieliński', 'Szymański', 'Woźniak', 'Dąbrowski', 'Kozłowski', 'Jankowski', 'Mazur', 'Kwiatkowski', 'Krawczyk', 'Piotrowski', 'Grabowski', 'Pawłowski', 'Michalski', 'Zając'],
    townStart: ['Biało', 'Czarno', 'Stare', 'Nowe', 'Dęb', 'Brzez', 'Lip', 'Krasn', 'Wol', 'Złot', 'Gór', 'Zielon'],
    townEnd: ['wice', 'ów', 'gród', 'any', 'ice', 'sk', 'nik', 'owo', 'ec', 'na Górze', 'ki', 'opol'],
    clubPatterns: ['KS {T}', 'MKS {T}', 'GKS {T}', 'Górnik {T}', 'Orzeł {T}', 'Polonia {T}', 'Unia {T}', 'Olimpia {T}', 'Stal {T}', 'Sparta {T}'],
  },
};

// The hand-written pools above were the only source of people's names before
// the Onomaverse data (see personNames.ts). Their first and last names now serve
// as the last fallback and to recognise generated names in old saves.
// Overseas people, grouped as "Rest of World", had this small mixed pool.
export const LEGACY_ROW_FIRST = ['Kofi', 'Mateo', 'Ivan', 'Kenji', 'Amadou', 'Thiago', 'Nikola', 'Emeka', 'Sven', 'Diego', 'Yusuf', 'Marek', 'Tomasz', 'Kwame', 'Ali'];
export const LEGACY_ROW_LAST = ['Mensah', 'Novak', 'Okafor', 'Kovač', 'Diallo', 'Haddad', 'Lindqvist', 'Tanaka', 'Popescu', 'Silva', 'Kowalski', 'Bakari', 'Petrov', 'Ramos', 'Yilmaz'];

export function townName(rng: Rng, nation: NationId): string {
  const pool = NAME_POOLS[nation];
  return rng.pick(pool.townStart) + rng.pick(pool.townEnd);
}

export function clubName(rng: Rng, nation: NationId, town: string): string {
  return rng.pick(NAME_POOLS[nation].clubPatterns).replace('{T}', town);
}

export function uniqueClubName(rng: Rng, nation: NationId, used: Set<string>): { name: string; town: string } {
  for (let i = 0; i < 200; i++) {
    const town = townName(rng, nation);
    if ([...used].some((n) => n.includes(town))) continue;
    const name = clubName(rng, nation, town);
    used.add(name);
    return { name, town };
  }
  // Very unlikely fallback: add a number.
  const town = townName(rng, nation) + ' ' + rng.int(2, 99);
  const name = clubName(rng, nation, town);
  used.add(name);
  return { name, town };
}

export function shortName(name: string, town: string): string {
  return town.length <= 14 ? town : name.slice(0, 14);
}
