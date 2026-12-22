'use strict';

const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
const api = local ? 'http://127.0.0.1:8787' : 'https://checkout.ekguru.shop';
const names = { razorpay: 'Razorpay', cashfree: 'Cashfree' };
const sdk = { razorpay: 'https://checkout.razorpay.com/v1/checkout.js', cashfree: 'https://sdk.cashfree.com/js/v3/cashfree.js' };
const byId = id => document.getElementById(id);
const dialog = byId('checkout');
const detailsDialog = byId('book-details');
const displayCurrency = byId('display-currency');
const requestButton = byId('open-payment-request');
const productPicker = byId('payment-link-product');
const payBookButton = byId('pay-book-now');
const currencyPreferenceKey = 'ekguru:book-currency';
const rates = new Map([['USD', 1]]);
const razorpayCurrencies = new Set(['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'AED', 'NZD', 'JPY']);
const hindiCollections = ['hindi-grammar','hindi-readers', 'hindi-words', 'hindi-library'];
const romanTitles = {
  "grammar-01":"vyakaran vyakran shabd shabdon ki pehchan pahchan sangya kriya nouns adjectives","grammar-02":"vyakaran vyakran kriya aur kaal kal verbs tenses","grammar-03":"vyakaran vyakran vaakya vakya nirman nirmaan sentence formation","grammar-04":"vyakaran vyakran unnat hindi advanced Hindi","grammar-action":"vyakaran vyakran chitron mein chitra pictures picture grammar","real-life-01":"rozmarra rojmarra ki hindi conversation bolchal bol chaal speaking","comic-world-01":"Alex ka safar comics comic kahaniyan kahani story","listen-speak":"suniye aur boliye suno bolo speaking conversation dialogues","dictionary-600":"shabd aur vaakya vakya shabdkosh chitra shabdakosh vocabulary","stories-148":"kahani kahaniyan kahaniya kahaniyon ki duniya kathayen story reading comprehension",
  "shabd-1": "Hindi words vocabulary",
  "shabd-2": "Hindi words vocabulary",
  "hindi-fruits": "Phal",
  "hindi-vegetables": "Sabziyaan",
  "hindi-flowers": "Phool",
  "hindi-trees": "Ped",
  "hindi-animals": "Jaanvar",
  "hindi-birds": "Pakshi",
  "hindi-insects": "Keet",
  "hindi-aquatic-life": "Jal ke jeev",
  "hindi-reptiles": "Sareesrip",
  "hindi-dry-fruits": "Sookhe meve",
  "hindi-food": "Bhojan",
  "hindi-spices": "Masaale",
  "hindi-drinks": "Pey",
  "hindi-kitchen": "Rasoi",
  "hindi-home": "Ghar kee cheezen",
  "hindi-clothes": "Kapde",
  "hindi-accessories": "Saaj-saamaan",
  "hindi-stationery": "Likhne ka saamaan",
  "hindi-school-library": "School aur pustakaalay",
  "hindi-vehicles": "Vaahan",
  "hindi-professions": "Kaam aur peshe",
  "hindi-buildings": "Imaaraten",
  "hindi-tools": "Auzaar",
  "hindi-electronics": "Electronic upkaran",
  "hindi-music": "Vaadya yantra",
  "hindi-sports": "Khel",
  "hindi-toys": "Khilaune",
  "hindi-nature": "Prakriti",
  "hindi-weather": "Mausam",
  "hindi-space": "Antariksh",
  "hindi-festivals": "Tyohaar",
  "hindi-culture": "Bhaarateey sanskriti",
  "hindi-farming": "Khetee",
  "hindi-health": "Svaasthya",
  "hindi-body": "Mera shareer",
  "hindi-rajasthan": "Tab aur ab"
};
const descriptions = {
  "shabd-1": "Start with 676 Hindi words grouped by vowel sign. Sound out each word, then read it with the Roman spelling and English meaning.",
  "shabd-2": "Keep reading with 1,965 additional words. Follow the letter breakdowns and read each Hindi example sentence aloud.",
  "hindi-fruits": "Name the fruits in a basket. Read each Hindi name, then cover the English meaning and try it from memory.",
  "hindi-vegetables": "Make a shopping list in Hindi. Pick five vegetables and say which ones you would put in a curry.",
  "hindi-flowers": "Learn flower names in Hindi, then find a bloom you recognise by its shape or colour.",
  "hindi-trees": "Read the names of familiar trees. Which ones can you spot on a walk near home?",
  "hindi-animals": "Meet animals from farms, forests and grasslands. Say their Hindi names and sort them by habitat.",
  "hindi-birds": "Practise the names of birds. Choose one and describe its beak, colours or call.",
  "hindi-insects": "Explore the small creatures around a garden. Read each name aloud and look for familiar sounds.",
  "hindi-aquatic-life": "Discover Hindi names for creatures that live in water. Which can you name without the English hint?",
  "hindi-reptiles": "Read about reptiles and compare how they move. Try saying three new names from memory.",
  "hindi-dry-fruits": "Learn the Hindi names of nuts and dried fruits. Make a list of ingredients for a festive snack.",
  "hindi-food": "Build a menu in Hindi with everyday meals, snacks and sweets. Read the dishes aloud with a partner.",
  "hindi-spices": "Explore the spice box in Hindi. Choose a dish and name the spices you would use.",
  "hindi-drinks": "Learn the names of drinks and practise asking for a favourite in Hindi.",
  "hindi-kitchen": "Read the names of utensils and kitchen equipment. Match each object to a cooking task.",
  "hindi-home": "Take a room-by-room word hunt. Point to familiar things at home and name them in Hindi.",
  "hindi-clothes": "Practise clothing words in Hindi. Pick what you would wear on a hot day or a cold evening.",
  "hindi-accessories": "Name the accessories people wear or carry. Describe one by its shape and use.",
  "hindi-stationery": "Pack a pencil case in Hindi. Read the words for writing, drawing and organising supplies.",
  "hindi-school-library": "Explore the classroom and library in Hindi. Name the things you need to find and borrow a book.",
  "hindi-vehicles": "Read the names of vehicles and group them by travel on roads, rails, water or in the air.",
  "hindi-professions": "Meet people at work. Practise saying the name of a profession and describing what that person does.",
  "hindi-buildings": "Learn building names in Hindi and describe places you pass on the way to school.",
  "hindi-tools": "Build a workshop vocabulary. Match each tool to the job it helps a person do.",
  "hindi-electronics": "Read Hindi words for everyday devices and describe what you use each one for.",
  "hindi-music": "Explore musical instruments in Hindi. Which ones make sound with strings, air or a beat?",
  "hindi-sports": "Learn the names of sports and games. Explain a favourite game to a partner in Hindi.",
  "hindi-toys": "Name the toys you recognise, then choose a favourite and explain how you play with it.",
  "hindi-nature": "Read about land, water and landscapes. Draw a scene and label it with Hindi words.",
  "hindi-weather": "Build a weather vocabulary. Look out of the window and give a short forecast in Hindi.",
  "hindi-space": "Explore the sky and space in Hindi. Choose an object and practise describing it aloud.",
  "hindi-festivals": "Learn festival names and talk about a celebration you know using new Hindi words.",
  "hindi-culture": "Explore words for Indian traditions, clothing, food and the arts. Tell a story about one familiar custom.",
  "hindi-farming": "Learn the language of the farm, from seeds and tools to fields and harvests.",
  "hindi-health": "Practise everyday health words. Name familiar supplies and describe the people who help us stay well.",
  "hindi-body": "Find body parts and internal organs on labelled diagrams. Read their Hindi names and learn what they do.",
  "hindi-rajasthan": "Compare 20 pairs from everyday life, then discover 16 features of Rajasthan and learn their Hindi names.",
  '02': 'Build everyday Hindi vocabulary with photographs, Roman pronunciation and English meanings.',
  '03': 'Practise simple greetings, questions and everyday phrases in Hindi.',
  '04': 'Explore familiar actions and opposite words through pictures and short prompts.',
  '05': 'Read short Hindi stories and rhymes aloud, with pronunciation and meaning to help you.',
  '06': 'Explore Hindi vowel sounds through pictures and simple activities.',
  '07': 'Get ready to write with strokes, patterns and introductory vowel practice.',
  '08': 'Explore Hindi consonants and practise putting sounds together to read simple words.',
  '09': 'Practise vowel signs and the barakhadi combinations used in Hindi reading.',
  '10': 'Practise reading with half letters, joined consonants and short passages.',
  '306-01': 'Meet Hindi vowels through pictures and read-aloud practice.',
  '306-02': 'Recognize, trace and practise writing Hindi vowels.',
  '306-03': 'Get to know Hindi consonants through pictures and first words.',
  '306-04': 'Build and read Hindi words as you practise vowel marks (matras).',
  '306-05': 'Read barakhadi and practise the sounds made by consonants and vowel signs.',
  '306-06': 'Recognize half letters and joined consonants in everyday Hindi words.',
  bundle: 'The original ten digital books, from a first photo book to early reading.',
  barakhadi: 'Practise Hindi consonant and vowel-sign combinations to build reading confidence.',
  ginti: 'Explore Hindi numbers and counting practice.',
  swar: 'Meet 11 Hindi vowels with picture words, sound comparisons and guided writing. Includes a read-aloud story, answer key and links to online pronunciation.',
  vyanjan: 'Learn 33 consonants in picture-led lessons. Practise hearing similar sounds, recognising letters and writing them. Includes a story and answers.',
  'classic-16': 'One purchase includes the original ten books and all six ages 3–6 titles, including the first photo book. Open each book in the private reader. The Hindi Learning Series is sold separately.',
};
const edition = {"swar":{"title":"Hindi Vowels | हिंदी के स्वर","subtitle":"Swar for Beginners with Pictures and Writing Practice","pages":36,"paras":["Start with अ and आ. Use familiar pictures to remember the sounds of Hindi vowels, say each one aloud and practise writing it.","स्वर सुनकर पहचानें। अ और आ के लिए एक-एक शब्द बोलिए।","Point to a picture before reading the letter. Can you recall the sound without looking at the Roman spelling?"]},"vyanjan":{"title":"Hindi Consonants | हिंदी के व्यंजन","subtitle":"Vyanjan, Letter Sounds and Writing Practice","pages":88,"paras":["Can you hear the difference between क and ख? Meet the consonants in Devanagari, connect them with familiar words and practise their shapes.","एक अक्षर चुनिए, उसकी ध्वनि बोलिए और उसका आकार लिखकर देखिए।","Work through a small group at a time. Ask a partner to say a letter and see if you can find it on the page."]},"barakhadi":{"title":"Hindi Barakhadi | हिंदी की बारहखड़ी","subtitle":"How Vowel Signs Change Hindi Syllables","pages":100,"paras":["Start with क. Add a vowel sign and listen to yourself say का, कि and की. See how matras change the sound and shape of a syllable.","क से का, कि और की कैसे बनते हैं? एक ही व्यंजन पर अलग-अलग मात्राएँ लगाकर पढ़िए।","For learners who already recognise the letters, this is a bridge from individual sounds to reading words. Follow one row and try it again with a different consonant."]},"ginti":{"title":"Hindi Numbers | हिंदी की गिनती","subtitle":"Ginti from 0 to 100 in Hindi and English","pages":128,"paras":["How do you say 23 in Hindi? Match digits with their Hindi names and practise counting from zero to one hundred.","एक से सौ तक गिनती बोलिए। अब कोई भी संख्या चुनकर उसे अंकों और शब्दों में पहचानिए।","Try a number out of order, say its name and find it again on the page. Use prices, house numbers or a calendar for a short lesson at home."]},"shabd-1":{"title":"My First Hindi Words, Part 1 | शब्दों की दुनिया भाग १","subtitle":"676 Words Grouped by Matra and Length","pages":228,"paras":["Join घ and र to read घर (ghar, home). Then read यह मेरा घर है। A short sentence helps a new reader remember what the word means.","अक्षर जोड़कर घर पढ़िए। फिर मात्रा बदलकर नए शब्दों की आवाज़ पहचानिए।","Choose a vowel sign, start with two-letter words and move on to longer ones. The 676 entries pair Devanagari with Roman Hindi and English so that you can practise alone or with a teacher."]},"shabd-2":{"title":"Hindi Word Reader, Part 2 | शब्दों की दुनिया भाग २","subtitle":"1,965 New Words with Pronunciation Guides and Examples","pages":420,"paras":["Ready for a longer Hindi word? Start with आम (aam, mango), notice the letters and read the example aloud. Then move through longer words at your own pace.","मात्रा के अनुसार अपना पाठ चुनिए। छोटे शब्दों से शुरू करके लंबे शब्द और उनके उदाहरण पढ़िए।","This second reader adds 1,965 words to Part 1. Entries are grouped by vowel sign and length, with letter breakdowns, Roman Hindi, English meanings and short Hindi examples."]},"hindi-fruits":{"title":"Fruits in Hindi | फल","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Name the fruits in a basket. Read each Hindi name, then cover the English meaning and try it from memory.","आम और सेब के बीजों में क्या फ़र्क है? अपनी टोकरी के फलों के नाम हिंदी में बोलिए।","Try these words aloud — आम (aam, mango) and सेब (seb, apple). Pair the Hindi script with the Roman spelling, then use the English meaning to check your answer. Take turns with a family member or tutor."]},"hindi-vegetables":{"title":"Vegetables in Hindi | सब्ज़ियाँ","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Make a shopping list in Hindi. Pick five vegetables and say which ones you would put in a curry.","आज की सब्ज़ी के लिए क्या खरीदेंगे? बाज़ार की सूची हिंदी में बनाइए।","Try these words aloud — आलू (aaloo, potato) and प्याज (pyaaj, onion). Choose one word you already know and one that is new. Read both in Devanagari, then use the Roman spelling and English meaning to check yourself."]},"hindi-flowers":{"title":"Flowers in Hindi | फूल","subtitle":"75 Hindi Words with Roman Hindi and English Meanings","pages":28,"paras":["Learn flower names in Hindi, then find a bloom you recognise by its shape or colour.","रंग और आकार देखकर फूल पहचानिए। अपने पसंदीदा फूल का नाम बोलिए।","Try these words aloud — गुलाब (gulaab, rose) and कमल (kamal, lotus). Read the Hindi example, check the English meaning and ask a partner to use one of the words in a question."]},"hindi-trees":{"title":"Trees in Hindi | पेड़","subtitle":"75 Hindi Words with Roman Hindi and English Meanings","pages":28,"paras":["Read the names of familiar trees. Which ones can you spot on a walk near home?","अपने आसपास के पेड़ों को पहचानिए और उनकी पत्तियों का वर्णन कीजिए।","Try these words aloud — नीम (neem, neem) and पीपल (peepal, sacred fig). For a five-minute lesson, choose three entries. Read the Devanagari, check the Roman spelling and try to recall the meanings with the English hidden."]},"hindi-animals":{"title":"Animals in Hindi | जानवर","subtitle":"200 Hindi Words with Roman Hindi and English Meanings","pages":66,"paras":["Meet animals from farms, forests and grasslands. Say their Hindi names and sort them by habitat.","खेत, घास के मैदान और जंगल में रहने वाले जानवरों को अलग-अलग समूहों में रखिए।","Try these words aloud — गाय (gaay, cow) and भैंस (bhains, water buffalo). Pair the Hindi script with the Roman spelling, then use the English meaning to check your answer. Take turns with a family member or tutor."]},"hindi-birds":{"title":"Birds in Hindi | पक्षी","subtitle":"150 Hindi Words with Roman Hindi and English Meanings","pages":52,"paras":["Practise the names of birds. Choose one and describe its beak, colours or call.","चोंच और पंखों को ध्यान से देखिए। कौन-सा पक्षी आपने घर के पास देखा है?","Try these words aloud — मोर (mor, peacock) and मोरनी (mornee, peahen). Choose one word you already know and one that is new. Read both in Devanagari, then use the Roman spelling and English meaning to check yourself."]},"hindi-insects":{"title":"Insects in Hindi | कीट","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Explore the small creatures around a garden. Read each name aloud and look for familiar sounds.","बगीचे के छोटे जीवों को पहचानिए। किसी एक कीट की चाल का वर्णन कीजिए।","Try these words aloud — चींटी (cheentee, ant) and काली चींटी (kaalee cheentee, black ant). Read the Hindi example, check the English meaning and ask a partner to use one of the words in a question."]},"hindi-aquatic-life":{"title":"Aquatic Animals in Hindi | जल के जीव","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Discover Hindi names for creatures that live in water. Which can you name without the English hint?","पानी में रहने वाले जीवों में क्या अंतर है? उनके नाम पढ़कर बोलिए।","Try these words aloud — मछली (machhlee, fish) and सुनहरी मछली (sunahree machhlee, goldfish). For a five-minute lesson, choose three entries. Read the Devanagari, check the Roman spelling and try to recall the meanings with the English hidden."]},"hindi-reptiles":{"title":"Reptiles in Hindi | सरीसृप","subtitle":"50 Hindi Words with Roman Hindi and English Meanings","pages":21,"paras":["Read about reptiles and compare how they move. Try saying three new names from memory.","कौन रेंगता है और कौन तैरता है? सरीसृपों के नाम और उनका चलना समझिए।","Try these words aloud — साँप (saanp, snake) and नाग (naag, cobra). Pair the Hindi script with the Roman spelling, then use the English meaning to check your answer. Take turns with a family member or tutor."]},"hindi-dry-fruits":{"title":"Nuts and Dried Fruit in Hindi | सूखे मेवे","subtitle":"50 Hindi Words with Roman Hindi and English Meanings","pages":21,"paras":["Learn the Hindi names of nuts and dried fruits. Make a list of ingredients for a festive snack.","घर की किसी मिठाई के लिए सूखे मेवों की सूची बनाइए।","Try these words aloud — बादाम (baadaam, almond) and काजू (kaajoo, cashew). Choose one word you already know and one that is new. Read both in Devanagari, then use the Roman spelling and English meaning to check yourself."]},"hindi-food":{"title":"Food in Hindi | भोजन","subtitle":"200 Hindi Words with Roman Hindi and English Meanings","pages":66,"paras":["Build a menu in Hindi with everyday meals, snacks and sweets. Read the dishes aloud with a partner.","नाश्ते से लेकर रात के खाने तक अपनी पसंद के व्यंजन चुनिए।","Try these words aloud — रोटी (rotee, flatbread) and चावल (chaaval, cooked rice). Read the Hindi example, check the English meaning and ask a partner to use one of the words in a question."]},"hindi-spices":{"title":"Spices in Hindi | मसाले","subtitle":"75 Hindi Words with Roman Hindi and English Meanings","pages":28,"paras":["Explore the spice box in Hindi. Choose a dish and name the spices you would use.","मसाले की डिब्बी खोलिए। किन मसालों को आप खुशबू से पहचान सकते हैं?","Try these words aloud — हल्दी (haldee, turmeric) and धनिया (dhaniyaa, coriander seeds). For a five-minute lesson, choose three entries. Read the Devanagari, check the Roman spelling and try to recall the meanings with the English hidden."]},"hindi-drinks":{"title":"Drinks in Hindi | पेय","subtitle":"50 Hindi Words with Roman Hindi and English Meanings","pages":21,"paras":["Learn the names of drinks and practise asking for a favourite in Hindi.","किसी मेहमान से पूछिए कि वे क्या पीना पसंद करेंगे।","Try these words aloud — पानी (paanee, water) and दूध (doodh, milk). Pair the Hindi script with the Roman spelling, then use the English meaning to check your answer. Take turns with a family member or tutor."]},"hindi-kitchen":{"title":"Kitchen Utensils in Hindi | रसोई","subtitle":"150 Hindi Words with Roman Hindi and English Meanings","pages":52,"paras":["Read the names of utensils and kitchen equipment. Match each object to a cooking task.","खाना बनाने से परोसने तक किन बर्तनों की ज़रूरत पड़ती है?","Try these words aloud — थाली (thaalee, plate) and कटोरी (katoree, small bowl). Choose one word you already know and one that is new. Read both in Devanagari, then use the Roman spelling and English meaning to check yourself."]},"hindi-home":{"title":"Around the House in Hindi | घर की चीज़ें","subtitle":"200 Hindi Words with Roman Hindi and English Meanings","pages":66,"paras":["Take a room-by-room word hunt. Point to familiar things at home and name them in Hindi.","एक कमरा चुनिए और उसमें रखी पाँच चीज़ों के नाम बोलिए।","Try these words aloud — दरवाज़ा (darvaaza, door) and खिड़की (khidkee, window). Read the Hindi example, check the English meaning and ask a partner to use one of the words in a question."]},"hindi-clothes":{"title":"Clothes in Hindi | कपड़े","subtitle":"150 Hindi Words with Roman Hindi and English Meanings","pages":52,"paras":["Practise clothing words in Hindi. Pick what you would wear on a hot day or a cold evening.","मौसम बदलने के साथ आपके कपड़े कैसे बदलते हैं?","Try these words aloud — कमीज़ (kameez, shirt) and पैंट (paint, trousers). For a five-minute lesson, choose three entries. Read the Devanagari, check the Roman spelling and try to recall the meanings with the English hidden."]},"hindi-accessories":{"title":"Accessories in Hindi | साज-सामान","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Name the accessories people wear or carry. Describe one by its shape and use.","घर से निकलते समय आप क्या पहनते हैं और क्या साथ ले जाते हैं?","Try these words aloud — चश्मा (chashma, glasses) and घड़ी (ghadee, watch). Pair the Hindi script with the Roman spelling, then use the English meaning to check your answer. Take turns with a family member or tutor."]},"hindi-stationery":{"title":"Stationery in Hindi | लिखने का सामान","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Pack a pencil case in Hindi. Read the words for writing, drawing and organising supplies.","अपना बस्ता खोलिए और लिखने या चित्र बनाने का सामान पहचानिए।","Try these words aloud — पेंसिल (pensil, pencil) and कलम (kalam, pen). Choose one word you already know and one that is new. Read both in Devanagari, then use the Roman spelling and English meaning to check yourself."]},"hindi-school-library":{"title":"School & Library in Hindi | स्कूल और पुस्तकालय","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Explore the classroom and library in Hindi. Name the things you need to find and borrow a book.","कक्षा से पुस्तकालय तक काम आने वाली चीज़ों के नाम पढ़िए।","Try these words aloud — श्यामपट्ट (shyaampatt, blackboard) and स्कूल बैग (skool baig, school bag). Read the Hindi example, check the English meaning and ask a partner to use one of the words in a question."]},"hindi-vehicles":{"title":"Vehicles in Hindi | वाहन","subtitle":"150 Hindi Words with Roman Hindi and English Meanings","pages":52,"paras":["Read the names of vehicles and group them by travel on roads, rails, water or in the air.","सड़क, रेल, पानी और आसमान में चलने वाले वाहनों को अलग कीजिए।","Try these words aloud — बस (bas, bus) and कार (kaar, car). For a five-minute lesson, choose three entries. Read the Devanagari, check the Roman spelling and try to recall the meanings with the English hidden."]},"hindi-professions":{"title":"Professions in Hindi | काम और पेशे","subtitle":"200 Hindi Words with Roman Hindi and English Meanings","pages":66,"paras":["Meet people at work. Practise saying the name of a profession and describing what that person does.","अपने आसपास के लोगों का काम समझिए और उनके पेशे का नाम बोलिए।","Try these words aloud — डॉक्टर (doktar, doctor) and शिक्षक (shikshak, teacher). Pair the Hindi script with the Roman spelling, then use the English meaning to check your answer. Take turns with a family member or tutor."]},"hindi-buildings":{"title":"Buildings in Hindi | इमारतें","subtitle":"150 Hindi Words with Roman Hindi and English Meanings","pages":52,"paras":["Learn building names in Hindi and describe places you pass on the way to school.","स्कूल जाते समय रास्ते में कौन-कौन सी इमारतें दिखाई देती हैं?","Try these words aloud — घर (ghar, house) and विद्यालय (vidyaalay, school). Choose one word you already know and one that is new. Read both in Devanagari, then use the Roman spelling and English meaning to check yourself."]},"hindi-tools":{"title":"Tools in Hindi | औज़ार","subtitle":"150 Hindi Words with Roman Hindi and English Meanings","pages":52,"paras":["Build a workshop vocabulary. Match each tool to the job it helps a person do.","किस काम के लिए कौन-सा औज़ार चुनेंगे? नाम को उसके उपयोग से जोड़िए।","Try these words aloud — हथौड़ा (hathaudaa, hammer) and आरी (aaree, hand saw). Read the Hindi example, check the English meaning and ask a partner to use one of the words in a question."]},"hindi-electronics":{"title":"Electronics in Hindi | इलेक्ट्रॉनिक उपकरण","subtitle":"150 Hindi Words with Roman Hindi and English Meanings","pages":52,"paras":["Read Hindi words for everyday devices and describe what you use each one for.","घर में इस्तेमाल होने वाले उपकरण पहचानिए और उनका काम बताइए।","Try these words aloud — मोबाइल फ़ोन (mobaail fon, mobile phone) and लैपटॉप (laiptop, laptop). For a five-minute lesson, choose three entries. Read the Devanagari, check the Roman spelling and try to recall the meanings with the English hidden."]},"hindi-music":{"title":"Musical Instruments in Hindi | वाद्य यंत्र","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Explore musical instruments in Hindi. Which ones make sound with strings, air or a beat?","तार, हवा और ताल से ध्वनि कैसे निकलती है? अलग-अलग वाद्य यंत्र पहचानिए।","Try these words aloud — तबला (tabla, tabla) and ढोलक (dholak, dholak). Pair the Hindi script with the Roman spelling, then use the English meaning to check your answer. Take turns with a family member or tutor."]},"hindi-sports":{"title":"Sports in Hindi | खेल","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Learn the names of sports and games. Explain a favourite game to a partner in Hindi.","अपने मनपसंद खेल को खेलने का तरीका किसी दोस्त को समझाइए।","Try these words aloud — क्रिकेट (kriket, cricket) and फुटबॉल (phutbol, football). Choose one word you already know and one that is new. Read both in Devanagari, then use the Roman spelling and English meaning to check yourself."]},"hindi-toys":{"title":"Toys in Hindi | खिलौने","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Name the toys you recognise, then choose a favourite and explain how you play with it.","बचपन का एक खिलौना चुनिए और बताइए कि आप उससे कैसे खेलते थे।","Try these words aloud — गुड़िया (gudiya, doll) and गेंद (gend, ball). Read the Hindi example, check the English meaning and ask a partner to use one of the words in a question."]},"hindi-nature":{"title":"Nature in Hindi | प्रकृति","subtitle":"150 Hindi Words with Roman Hindi and English Meanings","pages":52,"paras":["Read about land, water and landscapes. Draw a scene and label it with Hindi words.","किसी प्राकृतिक दृश्य का चित्र बनाइए और उसमें दिखने वाली चीज़ों के नाम लिखिए।","Try these words aloud — नदी (nadee, river) and पहाड़ (pahaad, mountain). For a five-minute lesson, choose three entries. Read the Devanagari, check the Roman spelling and try to recall the meanings with the English hidden."]},"hindi-weather":{"title":"Weather in Hindi | मौसम","subtitle":"75 Hindi Words with Roman Hindi and English Meanings","pages":28,"paras":["Build a weather vocabulary. Look out of the window and give a short forecast in Hindi.","खिड़की से बाहर देखिए। आज के मौसम का हाल दो वाक्यों में बताइए।","Try these words aloud — मौसम (mausam, weather) and बादल (baadal, cloud). Pair the Hindi script with the Roman spelling, then use the English meaning to check your answer. Take turns with a family member or tutor."]},"hindi-space":{"title":"Space in Hindi | अंतरिक्ष","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Explore the sky and space in Hindi. Choose an object and practise describing it aloud.","आसमान में क्या दिखाई देता है? अंतरिक्ष से जुड़े शब्द बोलकर देखिए।","Try these words aloud — सूर्य (soorya, Sun) and चंद्रमा (chandramaa, Moon). Choose one word you already know and one that is new. Read both in Devanagari, then use the Roman spelling and English meaning to check yourself."]},"hindi-festivals":{"title":"Festivals in Hindi | त्योहार","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Learn festival names and talk about a celebration you know using new Hindi words.","अपने घर में मनाए जाने वाले एक त्योहार की कहानी सुनाइए।","Try these words aloud — दीपावली (deepaavalee, Diwali) and होली (holee, Holi). Read the Hindi example, check the English meaning and ask a partner to use one of the words in a question."]},"hindi-culture":{"title":"Indian Culture in Hindi | भारतीय संस्कृति","subtitle":"200 Hindi Words with Roman Hindi and English Meanings","pages":66,"paras":["Explore words for Indian traditions, clothing, food and the arts. Tell a story about one familiar custom.","कपड़ों, खानपान और कलाओं के ज़रिए भारत की अलग-अलग परंपराएँ जानिए।","Try these words aloud — कठपुतली (kathputlee, string puppet) and घाघरा-चोली (ghaaghra-cholee, skirt and blouse). For a five-minute lesson, choose three entries. Read the Devanagari, check the Roman spelling and try to recall the meanings with the English hidden."]},"hindi-farming":{"title":"Agriculture in Hindi | खेती","subtitle":"150 Hindi Words with Roman Hindi and English Meanings","pages":52,"paras":["Learn the language of the farm, from seeds and tools to fields and harvests.","बीज बोने से फ़सल काटने तक किसान किन चीज़ों का इस्तेमाल करते हैं?","Try these words aloud — खेत (khet, field) and हल (hal, plough). Pair the Hindi script with the Roman spelling, then use the English meaning to check your answer. Take turns with a family member or tutor."]},"hindi-health":{"title":"Health in Hindi | स्वास्थ्य","subtitle":"100 Hindi Words with Roman Hindi and English Meanings","pages":35,"paras":["Practise everyday health words. Name familiar supplies and describe the people who help us stay well.","स्वास्थ्य से जुड़ी रोज़मर्रा की चीज़ों के नाम और उनके काम पहचानिए।","Try these words aloud — दवा (dava, medicine) and पट्टी (pattee, bandage). Choose one word you already know and one that is new. Read both in Devanagari, then use the Roman spelling and English meaning to check yourself."]},"hindi-body":{"title":"Body Parts and Organs in Hindi | मेरा शरीर","subtitle":"120 Hindi Words with Roman Hindi and English Meanings","pages":46,"paras":["Find body parts and internal organs on labelled diagrams. Read their Hindi names and learn what they do.","शरीर के बाहरी अंग और अंदरूनी अंग पहचानिए। दिल और फेफड़ों के काम में क्या अंतर है?","Try these words aloud — सिर (sir, head) and बाल (baal, hair). Read the Hindi example, check the English meaning and ask a partner to use one of the words in a question."]},"hindi-rajasthan":{"title":"Then and Now in Rajasthan | तब और अब","subtitle":"Everyday Hindi from Homes, Farms and Markets","pages":35,"paras":["Compare 20 pairs from everyday life, then discover 16 features of Rajasthan and learn their Hindi names.","राजस्थान के घर, बाज़ार और खेतों में पुराने और नए तरीकों को साथ-साथ देखिए।","What has changed in the way people cook, write and travel? Compare old and new ways of doing things. Follow the Rajasthan trail in Devanagari, Roman Hindi and English."]}};
Object.assign(edition,{"dhoopgaon-50":{"title":"50 Stories from Dhoopgaon | धूपगाँव की 50 कहानियाँ","subtitle":"Read a year of village adventures in Hindi, Hinglish and English","pages":106,"paras":["Why is the mango orchard singing? Where did Moti the puppy go? Join Aarav and Diya for 50 stories set in one Indian village. Read each story in Hindi, turn to the facing page for Roman Hindi and English, then use the three key words to tell it again. Each spread includes three or four pictures and a question to discuss.","धूपगाँव में आरव और दिया के साथ बारिश में नाव चलाइए, बगीचे की आवाज़ पहचानिए और अपने जवाब ज़ोर से सुनाइए। 50 कहानियाँ, 160 चित्र और 150 शब्दों का अभ्यास।"]},"baalgeet-50":{"title":"50 Hindi Rhymes | आलू कचालू और 49 बालगीत","subtitle":"Sing and play with Aalu Kachalu in Hindi, Hinglish and English","pages":56,"paras":["Sing a question to Aalu Kachalu. Make a fish with your hands. Beat the rhythm of a passing train. Each of 50 illustrated rhymes includes Devanagari, Roman Hindi, an English verse and one short activity for a child and a reading partner.","आलू कचालू, मछली, चंदा मामा और नटखट बंदर के साथ गाइए। हर बालगीत में एक चित्र, तीन तरह से पढ़ने का मौका और साथ खेलने के लिए एक छोटी गतिविधि है।"]}});
Object.assign(descriptions,{"dhoopgaon-50":"Read a year of village adventures in Hindi, Hinglish and English","baalgeet-50":"Sing and play with Aalu Kachalu in Hindi, Hinglish and English"});
Object.assign(edition,{"grammar-01":{"title":"Hindi Grammar 1 | शब्दों की पहचान","subtitle":"Recognising Words in Hindi","pages":101,"paras":["Which word names a person, and which tells you what that person does? Learn to spot the jobs words do in a sentence. Work through 19 lessons, 114 examples and 76 practice questions.","वाक्य पढ़िए और पहचानिए कि कौन-सा शब्द नाम बताता है और कौन-सा काम। फिर अपना एक वाक्य बनाइए।"]},"grammar-02":{"title":"Hindi Grammar 2 | क्रिया और काल","subtitle":"Verbs and Tenses in Everyday Hindi","pages":120,"paras":["Compare मैं पढ़ता हूँ with मैं पढ़ रहा हूँ. A habit and an action in progress call for different forms. Use 20 lessons, 120 examples, 128 verb forms and 80 questions to practise the difference.","रोज़ होने वाले काम और अभी चल रहे काम को अलग-अलग वाक्यों में कहिए। क्रिया बदलकर बीते और आने वाले समय की बात भी कीजिए।"]},"grammar-03":{"title":"Hindi Grammar 3 | वाक्य निर्माण","subtitle":"Building Hindi Sentences","pages":104,"paras":["Start with a few familiar words and turn them into a complete thought. Across 20 lessons, 120 examples and 80 questions, practise putting phrases in order, changing a statement and asking questions.","थोड़े से शब्दों को सही क्रम में रखकर वाक्य बनाइए। फिर उसी बात को सवाल की तरह पूछकर देखिए।"]},"grammar-04":{"title":"Hindi Grammar 4 | उन्नत हिंदी व्याकरण","subtitle":"Advanced Hindi Grammar in Context","pages":99,"paras":["What changes when you combine two ideas into one sentence? Read 114 examples across 19 lessons, then use 76 practice questions to check how your choice of words changes the meaning.","दो विचारों को जोड़कर अपनी बात साफ़ ढंग से कहिए। शब्द बदलकर देखिए कि वाक्य के अर्थ में क्या फ़र्क पड़ता है।"]},"grammar-action":{"title":"Hindi Grammar in Action | चित्रों में व्याकरण","subtitle":"Learn Through 55 Illustrated Scenes","pages":48,"paras":["Look at the first scene, say what is happening and predict what comes next. Eleven short picture sequences give you 55 chances to try a sentence aloud and notice what changes from one scene to the next.","पहला चित्र देखकर बताइए कि क्या हो रहा है। अगले चित्र में क्या बदला? दोनों को जोड़कर अपने शब्दों में कहानी सुनाइए।"]},"real-life-01":{"title":"Hindi in Real Life 1 | रोज़मर्रा की हिंदी","subtitle":"Everyday Conversations for Hindi Learners","pages":76,"paras":["Practise both sides of a conversation with 96 scenes across 12 chapters. Read one part aloud, cover the reply and answer in your own words. Switch roles with a friend, family member or tutor.","एक संवाद चुनिए। पहले एक भूमिका बोलिए, फिर दूसरी। जवाब छिपाकर अपनी तरह से बातचीत आगे बढ़ाइए।"]},"comic-world-01":{"title":"Hindi Comic World 1 | एलेक्स का सफ़र","subtitle":"Ten Illustrated Stories for Hindi Learners","pages":44,"paras":["Follow Alex through ten short comics in 50 panels. Use faces, gestures and the setting to work out what someone might say. Read the dialogue, then retell a favourite scene without looking at the words.","एलेक्स के साथ दस छोटी कहानियाँ पढ़िए। चित्र देखकर अगला संवाद सोचिए और फिर अपनी पसंद का दृश्य सुनाइए।"]},"listen-speak":{"title":"Hindi Listening and Speaking | सुनिए और बोलिए","subtitle":"24 Dialogues and 72 Speaking and Listening Activities","pages":77,"paras":["Use this text-based workbook with a partner or tutor. Ask them to read a line, listen for the detail you need and reply aloud. Switch roles as you work through 24 dialogues and 72 activities. Audio is not embedded in this edition.","साथी से एक पंक्ति पढ़ने को कहिए। ध्यान से सुनकर जवाब दीजिए और फिर भूमिकाएँ बदल लीजिए। यह पाठ आधारित अभ्यास पुस्तक है।"]},"dictionary-600":{"title":"Hindi Picture Dictionary | शब्द और वाक्य","subtitle":"600 Illustrated Entries with an English Index","pages":281,"paras":["Find a word in the English index or browse 13 groups of pictures. Cover the label, name what you see and use the word in a short sentence. Come back the next day to see which of the 600 entries you remember.","चित्र देखकर नाम बोलिए और उस शब्द से एक वाक्य बनाइए। अंग्रेज़ी अनुक्रमणिका से अपनी पसंद का शब्द भी खोज सकते हैं।"]},"stories-148":{"title":"148 Hindi Stories | कहानियों की दुनिया","subtitle":"Short Readings with Questions and Answers","pages":308,"paras":["Choose one of 148 short stories and read it aloud. Pause before the ending to predict what will happen. Answer the reading questions in your own words, check the answers and tell someone the story without the book.","एक कहानी पढ़िए। आख़िरी हिस्सा पढ़ने से पहले सोचिए कि आगे क्या होगा। सवालों के जवाब देकर कहानी अपने शब्दों में सुनाइए।"]}});
Object.assign(descriptions,{"grammar-01":"Recognising Words in Hindi","grammar-02":"Verbs and Tenses in Everyday Hindi","grammar-03":"Building Hindi Sentences","grammar-04":"Advanced Hindi Grammar in Context","grammar-action":"Learn Through 55 Illustrated Scenes","real-life-01":"Everyday Conversations for Hindi Learners","comic-world-01":"Ten Illustrated Stories for Hindi Learners","listen-speak":"24 Dialogues and 72 Speaking and Listening Activities","dictionary-600":"600 Illustrated Entries with an English Index","stories-148":"Short Readings with Questions and Answers"});
let drawingPageCount=0;
const canPurchase = item => Boolean(item && !item.previewOnly && Number.isSafeInteger(item.amountMinor) && item.amountMinor >= 100);
const isCollection = item => item.bookCount > 1;
const form = byId('payment-form');
const submit = form.querySelector('[type="submit"]');
const gatewayField = form.elements.namedItem('gateway');
const phoneField = form.elements.namedItem('phone');
let selected;
let detailProduct;
let catalogue = [];
let methods = [];
let cartCheckoutEnabled = false;
const cartAttemptStorage='ekguru:cart-attempt:v1';
let cartAttempt=null;
let submitting = false;
let preferredCurrency;
try {
  const saved = localStorage.getItem(currencyPreferenceKey);
  if (/^[A-Z]{3}$/.test(saved)) preferredCurrency = saved;
} catch {
  // Currency selection still works for the current page when storage is blocked.
}
const pageParams = new URLSearchParams(location.search);
const orderId = pageParams.get('order');
const orderUuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
let activeOrder = orderUuid.test(orderId) ? { id: orderId, token: readOrderToken(orderId) } : null;
const linkedBook = pageParams.get('book');
const razorpayLink = !activeOrder && Boolean(linkedBook) && pageParams.get('gateway') === 'razorpay';
let openBookOnLoad = !activeOrder && Boolean(linkedBook);
let openRequestOnLoad = !activeOrder && pageParams.get('request') === 'payment';
let scrollToOlderBooks = !activeOrder && location.hash === '#ages-3-6' && !openBookOnLoad && !openRequestOnLoad;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function quote(cents, currency = displayCurrency.value, base='USD') {
  const rate = currency===base ? 1 : rates.get(currency) / rates.get(base);
  if(!(rate>0) || !Number.isFinite(rate))return;
  if (rate === undefined || !Number.isSafeInteger(cents)) return;
  const format = new Intl.NumberFormat(undefined, { style: 'currency', currency });
  const digits = format.resolvedOptions().maximumFractionDigits;
  const amount = Math.round(cents * rate / 10 ** (2 - digits));
  if (Number.isSafeInteger(amount) && amount > 0) {
    return { amount, text: format.format(amount / 10 ** digits) + ' ' + currency };
  }
}

function displayPrice(cents, base='USD') {
  return (quote(cents,displayCurrency.value,base) || quote(cents,base,base))?.text || '';
}

function renderPrice(node, {amountMinor, baseMinor, currency='USD'}) {
  node.dataset.baseCurrency=currency;
  if (!Number.isSafeInteger(amountMinor)) {
    delete node.dataset.amountMinor;
    delete node.dataset.baseMinor;
    node.textContent = 'Price coming soon';
    return;
  }
  node.dataset.amountMinor = amountMinor;
  node.dataset.baseMinor = baseMinor;
  node.replaceChildren();
  if (baseMinor > amountMinor) node.append(element('del', displayPrice(baseMinor,currency)));
  node.append(document.createTextNode(displayPrice(amountMinor,currency)));
}

function supportsCurrency(gateway, currency) {
  return gateway === 'razorpay' ? razorpayCurrencies.has(currency) : currency === 'USD';
}

function loadCurrencies(fx) {
  rates.clear();
  rates.set('USD', 1);
  for (const [currency, rate] of Object.entries(fx?.rates || {})) {
    if (currency !== 'USD' && razorpayCurrencies.has(currency) && Number.isFinite(rate) && rate > 0) {
      rates.set(currency, rate);
    }
  }
  const labels = new Intl.DisplayNames(undefined, {type: 'currency'});
  const codes = ['USD', ...[...rates.keys()].filter(code => code !== 'USD').sort()];
  displayCurrency.replaceChildren(...codes.map(code => new Option(code + ' · ' + labels.of(code), code)));
  if (preferredCurrency && !rates.has(preferredCurrency)) {
    displayCurrency.add(new Option(preferredCurrency + ' · temporarily unavailable', preferredCurrency));
  }
  displayCurrency.value = preferredCurrency || (rates.has(fx?.defaultCurrency) ? fx.defaultCurrency : 'USD');
  renderCurrencyStatus();
}

function renderCurrencyStatus() {
  const currency = displayCurrency.value;
  const note = byId('currency-status');
  if (!rates.has(currency)) {
    note.textContent = currency + ' is temporarily unavailable. Prices are shown in USD. Choose an available currency to check out.';
  } else if (dialog.open && !supportsCurrency(gatewayField.value, currency)) {
    note.textContent = 'Cashfree accepts USD. Choose USD or select Razorpay if available.';
  } else if (!methods.some(method => supportsCurrency(method, currency))) {
    note.textContent = 'Your payment link will confirm the amount and currency.';
  } else {
    note.textContent = '';
  }
}

displayCurrency.addEventListener('change', () => {
  preferredCurrency = displayCurrency.value;
  try { localStorage.setItem(currencyPreferenceKey, preferredCurrency); } catch {
    // Currency selection still works for the current page when storage is blocked.
  }
  for (const node of document.querySelectorAll('#catalogue .price[data-amount-minor], #product-related .price[data-amount-minor], #book-details-price[data-amount-minor], #shopping-panel .price[data-amount-minor]')) {
    renderPrice(node, { amountMinor: Number(node.dataset.amountMinor), baseMinor: Number(node.dataset.baseMinor),currency:node.dataset.baseCurrency });
  }
  if(detailProduct&&detailsDialog.open)renderMobilePurchase(detailProduct);
  if(byId('shopping-panel').open&&shoppingPanelKind==='bag')renderShoppingPanel();
  if (dialog.open) renderCheckout();
  else renderCurrencyStatus();
});

async function request(path, options) {
  const response = await fetch(api + path, { ...options, signal: options?.signal ?? AbortSignal.timeout(20000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'temporarily_unavailable');
  return data;
}

function openCheckout(product) {
  if (!canPurchase(product) || (product.productIds && !cartCheckoutEnabled)) return;
  selected = product;
  byId('checkout-status').textContent = '';
  gatewayField.replaceChildren(...methods.map(method => new Option(names[method], method)));
  const compatible = methods.find(method => supportsCurrency(method, displayCurrency.value));
  if (compatible) gatewayField.value = compatible;
  byId('checkout-currency').append(byId('currency-options'));
  dialog.showModal();
  renderCheckout();
}

function renderCheckout() {
  const currency = displayCurrency.value;
  const checkoutQuote = supportsCurrency(gatewayField.value, currency) && quote(selected.amountMinor,currency,selected.currency);
  byId('checkout-summary').textContent = selected.title + (checkoutQuote ? ' · ' + checkoutQuote.text : '');
  const canDownload=selected.id==='classic-16'&&selected.pdfDownload===true ||
    selected.productIds?.includes('classic-16')&&catalogue.some(p=>p.id==='classic-16'&&p.pdfDownload===true);
  const statement=dialog.querySelector('.purchase-policy + .purchase-policy');
  if(statement){
    let copy=statement.querySelector('[data-checkout-format]');
    if(!copy){copy=document.createElement('span');copy.dataset.checkoutFormat='';const text=statement.firstChild;if(text?.nodeType===3)text.replaceWith(copy);else statement.prepend(copy);}
    copy.textContent=(canDownload
      ? 'For Classic Hindi Collection only, unlock with your reading code to download the 16 PDFs. Any other books in this order are online-only. '
      : 'Online reading only. One browser per order at a time. No PDF downloads or printing. ')+
      'Purchases are final except where required by law. ';
  }
  const lineItems=byId('checkout-items');lineItems.replaceChildren();lineItems.hidden=!selected.cartItems;
  if(selected.cartItems)for(const item of selected.cartItems)lineItems.append(element('li',item.title+' · '+displayPrice(item.amountMinor,item.currency)));
  if(selected.cartItems)lineItems.append(element('li','Prices are checked again at payment. Currency conversion can affect rounding.','bag-note'));
  submit.disabled = submitting || !checkoutQuote || Boolean(selected.productIds && !cartCheckoutEnabled);
  gatewayField.disabled = submitting;
  displayCurrency.disabled = submitting;
  showPhone();
  renderCurrencyStatus();
}

function renderBookDetails(product, resetForm = false) {
  detailProduct = product;
  positionClassicGrid(product?.id==='classic-16');
  byId('book-details-title').textContent = edition[product?.id]?.title || product?.title || 'Request a payment link';
  byId('book-details-product').hidden = !product;
  byId('product-breadcrumb').hidden = !product;
  byId('product-reviews').hidden = !product;
  byId('product-related').hidden = !product;
  payBookButton.hidden = !canPurchase(product) || !methods.length;
  byId('book-payment-availability').hidden = !canPurchase(product) || !razorpayLink || Boolean(methods.length);
  payBookButton.textContent = razorpayLink ? 'Pay with Razorpay' : 'Pay now';
  document.dispatchEvent(new CustomEvent('ekguru:payment-link-selection', {
    detail: { product: canPurchase(product) ? product : undefined, resetForm },
  }));
  byId('book-details-currency').hidden = Boolean(product && !canPurchase(product));
  if (!product) {byId('bundle-previews').hidden=true;byId('bundle-preview-jump').hidden=true;renderProductShopping(null);return;}
  byId('book-details-age').textContent = product.age;
  const about=byId('book-details-description'),copy=edition[product.id];
  if(copy) {
    about.replaceChildren(element('strong',copy.subtitle),...copy.paras.map((text,i)=>{const span=element('span',text);span.lang=i===1?'hi':'en';return span;}),element('small','Created by Prakash · EkGuru Hindi Learning Series'));
  }else about.textContent=descriptions[product.id] || 'Digital Hindi learning book.';
  renderPrice(byId('book-details-price'), product);
  const bundle = isCollection(product);
  renderProductPage(product);
  const preview = byId('book-details-preview');
  preview.hidden = bundle;
  preview.textContent = ['hindi-letters', ...hindiCollections].includes(product.collection) ? 'Open two sample pages' : 'View watermarked contents';
  if (!bundle) preview.href = './previews/' + product.id + '.jpg';
  else preview.removeAttribute('href');
  const included = byId('book-details-included');
  const contents = bundle && Array.isArray(product.contents) ? product.contents : [];
  included.hidden = !contents.length;
  included.replaceChildren(...contents.map(title => element('li', title)));
  if(bundle && bundleMembers(product).length) included.hidden=true;
  renderBundlePreviews(product);
  renderProductShopping(product);
}

function openBookDetails(product) {
  const chooseProduct = !product;
  byId('payment-link-book-picker').hidden = !chooseProduct;
  byId('book-details-currency').append(byId('currency-options'));
  if (chooseProduct) productPicker.value = '';
  renderBookDetails(product, true);
  if (chooseProduct) {
    detailsDialog.showModal();
    productPicker.focus();
  } else {
    detailsDialog.classList.add('store-product-page');
    document.querySelector('main.shop-wrap').hidden = true;
    detailsDialog.show();
    rememberProduct(product);
    bookMeta(product);
    window.scrollTo(0, 0);
    byId('book-details-title').focus({preventScroll:true});
    if(location.hash==='#bundle-previews'&&isCollection(product))requestAnimationFrame(()=>byId('bundle-previews').scrollIntoView());
  }
}

function bookUrl(product) { return '/books/?book=' + encodeURIComponent(product.id); }

// Public titles and asset IDs from the existing two collection pages.
const legacyBundleBooks = [
  ['01','My First Hindi Photo Book'],['02','My First Hindi Words'],
  ['03','My First Hindi Conversations'],['04','My First Hindi Actions and Opposites'],
  ['05','My First Hindi Stories and Rhymes'],['06','Hindi Sound Play: Swar'],
  ['07','Pre-Writing and Swar Companion'],['08','Hindi Vyanjan and First Decoding'],
  ['09','Hindi Matras and Barakhadi'],['10','Hindi Advanced Reading'],
  ['306-01','Meri Pehli Hindi Swar Kitaab'],['306-02','Hindi Swar Practice'],
  ['306-03','Meri Pehli Hindi Vyanjan Kitaab'],['306-04','Meri Pehli Hindi Shabd Aur Matra Kitaab'],
  ['306-05','Meri Pehli Hindi Barakhadi Kitaab'],['306-06','Meri Pehli Hindi Aadhe Akshar Kitaab']
];
function bundleMembers(product) {
  if (!isCollection(product)) return [];
  const knownCount=product.id==='bundle'?10:product.id==='classic-16'?16:0;
  const known=knownCount===product.bookCount?legacyBundleBooks.slice(0,knownCount):[];
  const contents=Array.isArray(product.contents)?product.contents.filter(x=>typeof x==='string'&&x.trim()):[];
  const normalizeTitle=t=>String(t).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
  const live=catalogue.filter(p=>!isCollection(p));
  if (known.length) {
    // These are fixed published collection IDs, independent of individual sale visibility.
    return known.map(([id,title])=>({id,title:live.find(p=>p.id===id)?.title||contents.find(t=>normalizeTitle(t)===normalizeTitle(title))||title}));
  }
  return contents.map(title=>{
    const match=live.find(p=>normalizeTitle(p.title)===normalizeTitle(title));
    return {id:match?.id||null,title};
  });
}
function bundleMedia(members) {
  return members.filter(m=>m.id&&/^[a-z0-9-]+$/i.test(m.id)).flatMap(m=>[
    {src:'./covers/'+encodeURIComponent(m.id)+'.jpg',label:m.title+' — Front cover'},
    {src:'./previews/'+encodeURIComponent(m.id)+'.jpg',label:m.title+' — Sample pages'}
  ]);
}
function openGalleryAt(src) {
  const index=galleryImages.findIndex(item=>item.src===src);
  if(index<0)return;
  const lightbox=byId('gallery-lightbox');
  if(!lightbox.open)lightbox.showModal();
  showGalleryImage(index);
}
function positionClassicGrid(classic) {
  const details=byId('book-details-product'), previews=byId('bundle-previews');
  details.classList.toggle('classic-collection-layout',classic);
  if(classic){
    if(previews.parentNode!==details)details.append(previews);
  }else if(previews.parentNode===details)byId('product-reviews').before(previews);
}
function openClassicMemberPreview(member) {
  galleryProduct=member;
  galleryImages=bundleMedia([member]).map((item,i)=>({...item,label:i===0?'Front cover':'Sample pages'}));
  if(!galleryImages.length)return;
  const lightbox=byId('gallery-lightbox');
  if(!lightbox.open)lightbox.showModal();
  showGalleryImage(1);
}
function classicBookCard(member,i) {
  const card=element('article',null,'bundle-preview-card classic-book-card');
  const titleId='classic-book-'+(i+1);
  const title=element('h4',member.title);
  title.id=titleId;
  card.setAttribute('aria-labelledby',titleId);
  card.append(element('p','Book '+String(i+1).padStart(2,'0'),'eyebrow'),title);
  if(member.id&&/^[a-z0-9-]+$/i.test(member.id)){
    const button=element('button',null,'bundle-image-button');button.type='button';
    button.setAttribute('aria-label','Preview '+member.title);
    const img=element('img');img.src='./covers/'+encodeURIComponent(member.id)+'.jpg';
    img.width=438;img.height=620;img.alt='';img.loading=i<4?'eager':'lazy';img.decoding='async';
    img.addEventListener('error',()=>{img.hidden=true;});
    button.append(img,element('span','Preview pages'));
    button.addEventListener('click',()=>openClassicMemberPreview(member));
    card.append(button);
  }else card.append(element('p','Preview not currently available.','detail'));
  return card;
}
function renderBundlePreviews(product) {
  const section=byId('bundle-previews'), grid=byId('bundle-preview-grid');
  const members=bundleMembers(product);
  section.hidden=!isCollection(product);
  const classic=product.id==='classic-16';
  byId('bundle-preview-jump').hidden=classic||!members.length;
  byId('bundle-previews-heading').textContent=classic?'All 16 books':'Explore every included book';
  section.querySelector('.bundle-preview-header > a').hidden=classic;
  section.querySelector(':scope > .detail').textContent=classic
    ?'Select any book to open its sample pages. The complete editions are available after purchase.'
    :'Select any cover or sample page to enlarge it. These pages are public samples. The complete books open in your private online reader after payment.';
  grid.replaceChildren();
  byId('bundle-preview-summary').textContent=classic&&members.length?'Choose a book to preview its sample pages.':members.length?members.length+' included titles · Browse covers and sample pages below.':'Individual preview details are not currently available.';
  if(!members.length)return;
  if(classic){grid.append(...members.map(classicBookCard));return;}
  members.forEach((member,i)=>{
    const card=element('article',null,'bundle-preview-card');
    card.append(element('p','Book '+String(i+1).padStart(2,'0'),'eyebrow'),element('h4',member.title));
    if(member.id&&/^[a-z0-9-]+$/i.test(member.id)){
      const pair=element('div',null,'bundle-preview-pair');
      for(const item of bundleMedia([member])){
        const button=element('button',null,'bundle-image-button');button.type='button';
        button.setAttribute('aria-label','Enlarge '+item.label);
        const img=element('img');img.src=item.src;img.width=438;img.height=620;img.alt='';img.loading='lazy';img.decoding='async';
        const label=element('span',item.src.includes('/covers/')?'Front cover':'Sample pages');
        img.addEventListener('error',()=>{img.hidden=true;button.disabled=true;label.textContent='Preview unavailable';});
        button.append(img,label);button.addEventListener('click',()=>openGalleryAt(item.src));pair.append(button);
      }
      card.append(pair);
      const live=catalogue.find(p=>p.id===member.id&&!isCollection(p));
      if(live){const a=element('a','View individual book →','bundle-individual-link');a.href=bookUrl(live);card.append(a);}
      else if(member.id==='01'&&sampleInCatalogue){const a=element('a','View free book →','bundle-individual-link');a.href='/books/#free-hindi-book';card.append(a);}
    }else card.append(element('p','Preview not currently available.','detail'));
    grid.append(card);
  });
}

let gallerySequence=0, galleryImages=[], galleryIndex=0, galleryProduct=null;
function showGalleryImage(index) {
  if(!galleryImages.length)return;
  galleryIndex=(index+galleryImages.length)%galleryImages.length;
  const item=galleryImages[galleryIndex];
  const targets=byId('gallery-lightbox').open?['product-main-image','gallery-large-image']:['product-main-image'];
  for(const id of targets){const img=byId(id);if(img.getAttribute('src')!==item.src)img.src=item.src;img.alt=galleryProduct.title+' — '+item.label;}
  const position=(galleryIndex+1)+' / '+galleryImages.length;
  byId('gallery-position').textContent=position;byId('gallery-large-position').textContent=position;
  byId('gallery-caption').textContent=item.label;
  byId('gallery-large-caption').textContent=item.label;
  [...byId('product-thumbnails').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===galleryIndex)));
}
function buildGallery(product,extra=[]) {
  const current=galleryProduct?.id===product.id?galleryImages[galleryIndex]?.src:null;
  const defaults=isCollection(product)
    ? bundleMedia(bundleMembers(product))
    : [{src:'./covers/'+encodeURIComponent(product.id)+'.jpg',label:'Front cover'},{src:'./previews/'+encodeURIComponent(product.id)+'.jpg',label:'Sample pages'}];
  galleryImages=[...defaults,...extra].filter((v,i,all)=>all.findIndex(x=>x.src===v.src)===i).slice(0,isCollection(product)?Math.max(40,defaults.length):40);
  galleryProduct=product;
  byId('product-gallery').hidden=!galleryImages.length;
  byId('book-details-product').classList.toggle('product-is-bundle',!galleryImages.length);
  const nodes=galleryImages.map((item,i)=>{const b=element('button',null,'gallery-thumb');b.type='button';b.setAttribute('aria-label',item.label);const img=element('img');img.src=item.src;img.alt='';img.loading='lazy';b.append(img);b.addEventListener('click',()=>showGalleryImage(i));return b;});
  byId('product-thumbnails').replaceChildren(...nodes);
  if(galleryImages.length)showGalleryImage(Math.max(0,galleryImages.findIndex(item=>item.src===current)));
}
async function loadGalleryExtras(product) {
  const seq=++gallerySequence;
  buildGallery(product);
  try {
    const response=await fetch('./product-media.json',{cache:'no-store'});if(!response.ok)return;
    const manifest=await response.json();const entries=manifest[product.id];
    if(seq!==gallerySequence||detailProduct?.id!==product.id||!Array.isArray(entries))return;
    const extra=entries.filter(x=>x&&typeof x.src==='string'&&/^media\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp|avif)$/i.test(x.src)&&typeof x.label==='string'&&x.label.length<=100).map(x=>({src:'./'+x.src,label:x.label}));
    if(extra.length)buildGallery(product,extra);
  }catch{}
}
for(const id of ['gallery-prev','gallery-large-prev'])byId(id).addEventListener('click',()=>showGalleryImage(galleryIndex-1));
for(const id of ['gallery-next','gallery-large-next'])byId(id).addEventListener('click',()=>showGalleryImage(galleryIndex+1));
byId('product-zoom').addEventListener('click',()=>{if(galleryImages.length){byId('gallery-lightbox').showModal();showGalleryImage(galleryIndex);}});
byId('product-gallery').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();showGalleryImage(galleryIndex+(e.key==='ArrowLeft'?-1:1));}});
byId('gallery-close').addEventListener('click',()=>byId('gallery-lightbox').close());
for(const id of ['product-main-image','gallery-large-image']){
  const image=byId(id);let start=null;
  image.addEventListener('touchstart',e=>{start=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null;},{passive:true});
  image.addEventListener('touchend',e=>{if(!start||!e.changedTouches.length)return;const t=e.changedTouches[0],dx=t.clientX-start[0],dy=t.clientY-start[1];start=null;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.5)showGalleryImage(galleryIndex+(dx<0?1:-1));},{passive:true});
  image.addEventListener('touchcancel',()=>{start=null;},{passive:true});
}
byId('gallery-lightbox').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();showGalleryImage(galleryIndex+(e.key==='ArrowLeft'?-1:1));}});
function renderProductPage(product) {
  byId('product-crumb-title').textContent = product.title;
  if(product.id==='classic-16'){
    gallerySequence++;
    galleryImages=[];galleryProduct=null;
    byId('product-gallery').hidden=true;
    byId('product-thumbnails').replaceChildren();
    byId('product-main-image').removeAttribute('src');
  }else void loadGalleryExtras(product);
  const classicPdf=product.id==='classic-16'&&product.pdfDownload===true;
  const specs=byId('book-details-product').querySelector('.product-specs dd');
  if(specs)specs.textContent=classicPdf?'Downloadable PDF + online reader':'View-only ebook';
  const pdfFact=byId('book-details-product').querySelector('.purchase-facts li:nth-child(2)');
  if(pdfFact)pdfFact.textContent=classicPdf?'Download each PDF after entering your reading code':'No PDF downloads or printing';
  const highlights=[classicPdf?'16 PDFs to download after unlocking your books':isCollection(product)?product.bookCount+' books in your private reader':'Read online with your private code','Preview available sample pages before purchase',product.age];
  byId('product-highlights').replaceChildren(...highlights.map(t=>element('li',t)));
  byId('product-availability-text').textContent=canPurchase(product)?(methods.length?'Available to purchase online':'Request a payment link'):'Preview only — not currently for sale';
  byId('product-buy-actions').append(payBookButton);
  const memberIds=new Set(bundleMembers(product).map(m=>m.id));
  const related = catalogue.filter(item => item.id !== product.id && !memberIds.has(item.id)).sort((a,b) => Number(b.collection === product.collection)-Number(a.collection === product.collection)).slice(0,4);
  byId('product-related-grid').replaceChildren(...related.map(productCard));
  byId('product-related').hidden = !related.length;
  resetReviewVerification();
  void loadProductReviews(product);
}
let reviewRequest = 0, publishedReviews = [];
async function loadProductReviews(product) {
  const seq = ++reviewRequest;
  const summary = byId('product-review-summary'), list = byId('product-review-list'), top = byId('product-rating-top');
  publishedReviews=[];byId('review-filter').hidden=true;list.replaceChildren(); summary.textContent = 'Loading reviews…'; top.textContent = 'Customer reviews';
  try {
    const response = await fetch('./approved-reviews.json', {cache:'no-store'});
    if (!response.ok) throw Error('reviews unavailable');
    const rows = await response.json();
    if (seq !== reviewRequest || detailProduct?.id !== product.id) return;
    const reviews = Array.isArray(rows) ? rows.filter(r => r && r.verifiedPurchase === true && r.productId === product.id && Number.isInteger(r.stars) && r.stars >= 1 && r.stars <= 5 && typeof r.name === 'string' && typeof r.text === 'string') : [];
    if (!reviews.length) { summary.textContent = 'No published reviews yet. Verified buyers can share their experience.'; top.textContent = 'No reviews yet'; return; }
    const average = reviews.reduce((sum,r)=>sum+r.stars,0)/reviews.length;
    const rating = average.toFixed(1)+' out of 5 · '+reviews.length+' review'+(reviews.length===1?'':'s');
    top.textContent = rating; summary.textContent = rating;
    for (let n=5;n>=1;n--) {
      const row=element('div',null,'rating-breakdown'), meter=element('progress');
      meter.max=reviews.length; meter.value=reviews.filter(r=>r.stars===n).length;
      meter.setAttribute('aria-label',n+' star reviews'); row.append(element('span',n+' ★'),meter,element('span',String(meter.value))); summary.append(row);
    }
    publishedReviews=reviews;byId('review-filter').hidden=false;renderPublishedReviews();
  } catch { if(seq===reviewRequest) {summary.textContent='Reviews are temporarily unavailable.';top.textContent='Reviews unavailable';} }
}
function renderPublishedReviews(){
  const list=byId('product-review-list'),rating=byId('review-rating-filter').value,sort=byId('review-sort').value;
  const rows=publishedReviews.filter(r=>rating==='all'||r.stars===Number(rating)).sort((a,b)=>sort==='high'?b.stars-a.stars:sort==='low'?a.stars-b.stars:String(b.date||'').localeCompare(String(a.date||'')));
  list.replaceChildren(...rows.map(r=>{
    const article=element('article',null,'customer-review'),stars=element('p','★'.repeat(r.stars)+'☆'.repeat(5-r.stars),'review-rating');
    stars.setAttribute('aria-label',r.stars+' out of 5 stars');
    article.append(element('strong',r.name),element('p','Verified purchase','verified-review-label'),stars,element('h4',r.title||'Customer review'),element('p',r.text));
    if(typeof r.date==='string')article.append(element('small',r.date));return article;
  }));
  if(!rows.length)list.textContent='No reviews match this filter.';
}
byId('review-sort').addEventListener('change',renderPublishedReviews);
byId('review-rating-filter').addEventListener('change',renderPublishedReviews);
let reviewProof=null;
function resetReviewVerification(){
  reviewProof=null;byId('product-review-form').reset();byId('product-review-form').hidden=true;
  byId('review-verify-form').reset();byId('review-verify-form').hidden=false;
  byId('review-verify-status').textContent='';byId('product-review-status').textContent='';
  try {const keys=Object.keys(sessionStorage).filter(k=>k.startsWith('ekguru-pdf-')&&orderUuid.test(k.slice('ekguru-pdf-'.length)));if(keys.length===1)byId('review-verify-form').elements.namedItem('order').value=keys[0].slice('ekguru-pdf-'.length);}catch{}
}
function reviewError(error){
  if(error.message==='purchase_required')return 'Purchase not verified for this book. Check your confirmed order and private book link.';
  if(error.message==='review_already_submitted')return 'You have already submitted a review for this product.';
  if(error.message==='too_many_requests')return 'Too many attempts. Try again later.';
  if(error.message==='invalid_review')return 'Check your rating, title, review and publication consent.';
  return 'Purchase verification or review service is temporarily unavailable. No review was accepted by this form.';
}
async function reviewRequestApi(path,auth,fields={}){
  const headers={'Content-Type':'application/json'};
  if(auth.token)headers.Authorization='Bearer '+auth.token;
  return request(path,{method:'POST',headers,body:JSON.stringify({orderId:auth.orderId,productId:auth.productId,email:auth.email,proof:auth.proof,...fields})});
}
byId('review-verify-form').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.currentTarget,p=detailProduct,status=byId('review-verify-status'),button=f.querySelector('[type=submit]');
  if(!p||button.disabled)return;
  const data=new FormData(f),orderId=String(data.get('order')).trim().toLowerCase(),email=String(data.get('email')).trim(),proof=String(data.get('proof')).trim();
  const auth={orderId,productId:p.id,token:readOrderToken(orderId),email,proof};
  if(!orderUuid.test(orderId)||(!auth.token&&(!email||!proof))){status.textContent='Enter a valid order reference and, if needed, the purchase email and private book link.';return;}
  button.disabled=true;status.textContent='Verifying confirmed payment…';
  try{const result=await reviewRequestApi('/book-reviews/verify',auth);if(result.eligible!==true||detailProduct?.id!==p.id)throw Error('purchase_required');reviewProof=auth;f.hidden=true;byId('product-review-form').hidden=false;status.textContent='Purchase verified. You may now write your review.';}
  catch(err){reviewProof=null;byId('product-review-form').hidden=true;status.textContent=reviewError(err);}
  finally{button.disabled=false;}
});
byId('product-review-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.currentTarget,auth=reviewProof,status=byId('product-review-status'),button=form.querySelector('[type=submit]');
  if(!auth||auth.productId!==detailProduct?.id||button.disabled||!form.reportValidity())return;
  const data=new FormData(form);if(data.get('website'))return;
  button.disabled=true;status.textContent='Submitting verified review…';
  try{
    const result=await reviewRequestApi('/book-reviews',auth,{name:String(data.get('name')).trim(),title:String(data.get('title')).trim(),review:String(data.get('review')).trim(),stars:Number(data.get('stars')),consent:data.get('consent')==='on'});
    if(result.accepted!==true)throw Error('review_unavailable');
    reviewProof=null;form.reset();form.hidden=true;byId('review-verify-status').textContent='Verified review received. It will appear after moderation.';
  }catch(err){status.textContent=reviewError(err);}
  finally{button.disabled=false;}
});
let sampleInCatalogue = false;
const normalizeSearch = value => String(value || '').normalize('NFC').toLocaleLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
function filterCatalogue() {
  const words = normalizeSearch(byId('book-search').value).split(' ').filter(Boolean);
  const category = byId('book-category').value;
  const sort = byId('book-sort').value;
  const products = new Map(catalogue.map((p,i)=>[String(p.id),{p,i}]));
  const sections = ['hindi-letters',...hindiCollections,'classic-set','ages-0-3','ages-3-6','other'];
  let count = 0;
  for (const id of sections) {
    const section=byId(id);
    for (const card of section.querySelectorAll('[data-book]')) {
      const item=products.get(card.dataset.book)?.p;
      const bundle=item && isCollection(item);
      const categoryMatch=category==='all'||(category==='bundles'&&bundle)||(!bundle&&category===id);
      const haystack=normalizeSearch([item?.title,item?.age,romanTitles[item?.id],descriptions[item?.id],edition[item?.id]?.title,edition[item?.id]?.subtitle,item?.id,item?.collection,({swar:'स्वर vowel',vyanjan:'व्यंजन consonant',barakhadi:'बारहखड़ी matra',ginti:'गिनती counting numbers'})[item?.id],...(item&&isCollection(item)?bundleMembers(item).map(m=>m.title):[])].join(' '));
      card.hidden=!(item&&categoryMatch&&words.every(word=>haystack.includes(word)));
      if(!card.hidden)count++;
    }
    section.hidden=![...section.querySelectorAll('[data-book]')].some(card=>!card.hidden);
  }
  for (const id of ['letter-books',...hindiCollections.map(id=>id+'-books'),'books','books-ages-3-6','other-books']) {
    const grid=byId(id);
    const cards=[...grid.children];
    cards.sort((a,b)=>{
      const x=products.get(a.dataset.book),y=products.get(b.dataset.book);
      if(!x||!y)return 0;
      const pa=quote(x.p.amountMinor,'USD',x.p.currency)?.amount??null,pb=quote(y.p.amountMinor,'USD',y.p.currency)?.amount??null;
      if(sort==='title')return String(x.p.title).localeCompare(String(y.p.title))||x.i-y.i;
      if(sort==='low'||sort==='high'){
        if(pa===null||pb===null)return (pa===null)-(pb===null)||x.i-y.i;
        return (sort==='low'?pa-pb:pb-pa)||x.i-y.i;
      }
      return x.i-y.i;
    });
    if(cards.some((card,i)=>grid.children[i]!==card))grid.append(...cards);
  }
  const drawing=byId('drawing-edition');
  drawing.hidden=!(drawingPageCount>0 && ['all','free'].includes(category) && words.every(word=>normalizeSearch(drawing.textContent+' kids drawing coloring colours activity workbook bacche chitra banao rang bharo bachchon ki kitab drawing book').includes(word)));
  if(!drawing.hidden)count++;
  const sample=byId('free-hindi-book');
  sample.hidden=!(sampleInCatalogue&&(category==='all'||category==='free'||category==='ages-0-3')&&words.every(word=>normalizeSearch(sample.textContent).includes(word)));
  if(!sample.hidden)count++;
  const ready=catalogue.length>0||sampleInCatalogue||drawingPageCount>0;
  byId('clear-book-search').hidden=!byId('book-search').value;
  byId('store-empty').hidden=!ready||count>0;
  byId('book-search-status').textContent=ready?count+' '+(count===1?'result':'results'):'';
  for(const button of document.querySelectorAll('[data-shop-category]'))button.setAttribute('aria-pressed',String(button.dataset.shopCategory===category));
}
byId('book-search').addEventListener('input',filterCatalogue);
byId('book-category').addEventListener('change',filterCatalogue);
byId('book-sort').addEventListener('change',filterCatalogue);
byId('clear-book-search').addEventListener('click',()=>{byId('book-search').value='';filterCatalogue();byId('book-search').focus();});
byId('reset-book-filters').addEventListener('click',()=>{byId('book-search').value='';byId('book-category').value='all';byId('book-sort').value='default';filterCatalogue();byId('book-search').focus();});


// Store shopping preferences: only product IDs, never payment or personal data.
const shopListsKey='ekguru:book-shopping:v1';
const shopLimits={saved:100,compare:3,recent:12,bag:30};
function cleanShopLists(raw) {
  const result={};
  for(const [key,max] of Object.entries(shopLimits)){
    const list=Array.isArray(raw?.[key])?raw[key]:[];
    result[key]=[...new Set(list.filter(x=>typeof x==='string'&&/^[a-z0-9-]{1,64}$/i.test(x)))].slice(0,max);
  }
  return result;
}
function loadShopLists(){try{return cleanShopLists(JSON.parse(localStorage.getItem(shopListsKey)||'{}'));}catch{return cleanShopLists({});}}
let shopLists=loadShopLists(), shoppingPanelKind='saved', feedbackTimer;
function saveShopLists(){try{localStorage.setItem(shopListsKey,JSON.stringify(shopLists));}catch{}}
function toggleShopItem(key,id){
  if(!['saved','compare','bag'].includes(key))return false;
  const list=shopLists[key];
  if(list.includes(id)){shopLists[key]=list.filter(x=>x!==id);return true;}
  if(list.length>=shopLimits[key])return false;
  shopLists[key]=[...list,id];return true;
}
function shopFeedback(message){
  const node=byId('shopping-feedback');node.textContent=message;node.hidden=false;
  clearTimeout(feedbackTimer);feedbackTimer=setTimeout(()=>{node.hidden=true;},3500);
}
function shopActionLabel(key,selected){
  if(key==='bag')return selected?'✓ In bag':'Add to bag';
  return key==='saved'?(selected?'♥ Saved':'♡ Save'):(selected?'✓ Added to compare':'Compare');
}
function updateShopControls(){
  for(const node of document.querySelectorAll('[data-shop-count]'))node.textContent=shopLists[node.dataset.shopCount].length;
  for(const button of document.querySelectorAll('[data-shop-action]')){
    const {shopAction:key,shopId:id}=button.dataset;
    const selected=shopLists[key].includes(id);
    button.setAttribute('aria-pressed',String(selected));
    button.textContent=button.dataset.shopRemove?'Remove':shopActionLabel(key,selected);
  }
}
function shopActionButton(key,product){
  const button=element('button',null,'shop-card-action');button.type='button';
  button.dataset.shopAction=key;button.dataset.shopId=product.id;
  const selected=shopLists[key].includes(product.id);
  button.setAttribute('aria-pressed',String(selected));button.setAttribute('aria-label',(key==='bag'?'Add to or remove from shopping bag: ':key==='saved'?'Save or remove ':'Compare or remove ')+product.title);
  button.textContent=shopActionLabel(key,selected);
  return button;
}
function rememberProduct(product){
  shopLists.recent=[product.id,...shopLists.recent.filter(id=>id!==product.id)].slice(0,shopLimits.recent);
  saveShopLists();updateShopControls();
}
function shoppingProducts(kind){return shopLists[kind].map(id=>catalogue.find(p=>p.id===id)).filter(Boolean);}
function renderShoppingPanel(){
  const kind=shoppingPanelKind, items=shoppingProducts(kind);
  byId('shopping-panel-title').textContent=({saved:'Saved books',compare:'Compare books',recent:'Recently viewed',bag:'Shopping bag'})[kind];
  const missing=shopLists[kind].length-items.length;
  byId('shopping-panel-info').textContent=(items.length?items.length+' available '+(items.length===1?'book':'books'):(kind==='compare'?'Select Compare on up to 3 books to compare them here.':'No available books in this list yet.'))+(missing?' · '+missing+' currently unlisted.':'')+' Lists are stored on this device.';
  const content=byId('shopping-panel-content');content.replaceChildren();
  byId('shopping-panel-clear').hidden=!shopLists[kind].length;
  if(!items.length)return;
  if(kind==='bag'){renderBag(content,items);updateShopControls();return;}
  if(kind==='compare'){
    const scroll=element('div',null,'shop-compare-scroll'),table=element('table',null,'shop-compare-table');
    const thead=element('thead'),head=element('tr');head.append(element('th','Book'));
    for(const item of items){const th=element('th');th.scope='col';const a=element('a',item.title);a.href=bookUrl(item);th.append(a);head.append(th);}
    thead.append(head);table.append(thead);
    const tbody=element('tbody');
    const rows=[
      ['Cover',p=>{const member=isCollection(p)?bundleMembers(p).find(m=>m.id):p;return member?shopCover(member.id):element('span','Collection');}],
      ['Price',p=>{const price=element('span',null,'price');renderPrice(price,p);return price;}],
      ['Age / level',p=>element('span',p.age||'See details')],
      ['Included books',p=>element('span',String(p.bookCount||1))],
      ['Format',()=>element('span','Online book')],
      ['Availability',p=>element('span',canPurchase(p)?'Available to order':'Preview only')],
      ['Preview',p=>{const a=element('a','Explore previews');a.href=bookUrl(p)+(isCollection(p)?'#bundle-previews':'');return a;}],
      ['Selection',p=>shopActionButton('compare',p)]
    ];
    for(const [label,make] of rows){const tr=element('tr'),th=element('th',label);th.scope='row';tr.append(th);for(const p of items){const td=element('td');td.append(make(p));tr.append(td);}tbody.append(tr);}
    table.append(tbody);scroll.append(table);content.append(scroll);
  }else{
    const grid=element('div',null,'shop-list-grid');grid.append(...items.map(productCard));content.append(grid);
  }
  updateShopControls();
}
function overlappingTitles(items){
  const seen=new Map();
  for(const p of items){
    const members=isCollection(p)?bundleMembers(p):[{id:p.id,title:p.title}];
    for(const m of members){
      const key=m.id||m.title.toLowerCase().trim();
      const previous=seen.get(key);
      if(previous)previous.count++;
      else seen.set(key,{title:m.title,count:1});
    }
  }
  return [...seen.values()].filter(x=>x.count>1).map(x=>x.title);
}
function renderBag(content,items){
  content.append(element('p',cartCheckoutEnabled?'Buy all eligible items in one secure payment. Prices are confirmed by the server.':'Combined checkout is currently unavailable. You can still purchase items individually.','bag-note'));
  const payable=items.filter(canPurchase);
  const base=payable.some(p=>p.currency==='INR')?'INR':'USD';
  const total=payable.reduce((sum,p)=>sum+(quote(p.amountMinor,base,p.currency)?.amount??NaN),0);
  const summary=element('p',null,'bag-total');
  summary.append(element('span','Estimated subtotal of available items'),element('strong',displayPrice(total,base)||'—'));
  content.append(summary);
  const overlap=overlappingTitles(payable);
  if(overlap.length){const warning=element('div',null,'bag-warning');warning.append(element('strong','Some books are included more than once'),element('p',overlap.join(' · ')),element('p','Review your selections to avoid buying overlapping collections.'));content.append(warning);}
  const rows=element('div',null,'bag-rows');
  for(const p of items){
    const row=element('article',null,'bag-row');
    const cover=isCollection(p)?bundleMembers(p).find(m=>m.id):p;
    if(cover)row.append(shopCover(cover.id));else row.append(element('span','Collection'));
    const info=element('div'),title=element('a',p.title);title.href=bookUrl(p);info.append(title,element('p',p.age||'Online book','detail'));
    const price=element('span',null,'price');renderPrice(price,p);info.append(price);
    const controls=element('div',null,'bag-row-actions');
    const remove=element('button','Remove','shop-card-action');remove.type='button';remove.dataset.shopAction='bag';remove.dataset.shopId=p.id;remove.dataset.shopRemove='true';controls.append(remove);
    const buy=element('a',canPurchase(p)?'Buy this item':'View details','button');buy.href=bookUrl(p);controls.append(buy);
    row.append(info,controls);rows.append(row);
  }
  content.append(rows);
  if(cartCheckoutEnabled){
    const action=element('button','Buy entire bag','button bag-checkout');action.type='button';
    action.disabled=!methods.length||items.length!==shopLists.bag.length||payable.length!==items.length||!payable.length||Boolean(overlap.length)||!quote(total,displayCurrency.value,base);
    action.addEventListener('click',()=>{if(action.disabled)return;byId('shopping-panel').close();openCheckout({id:'cart-v1',title:'Shopping bag ('+items.length+' items)',amountMinor:total,currency:base,productIds:items.map(p=>p.id).sort(),cartItems:items.map(p=>({title:p.title,amountMinor:p.amountMinor,currency:p.currency}))});});
    content.append(action);
    if(action.disabled)content.append(element('p','Remove unavailable or overlapping items and choose an available payment currency to continue.','bag-note'));
  }
}
function shopCover(id){
  const img=element('img');img.src='./covers/'+encodeURIComponent(id)+'.jpg';img.alt='';img.width=438;img.height=620;img.loading='lazy';img.decoding='async';return img;
}
function openShoppingPanel(kind){shoppingPanelKind=kind;renderShoppingPanel();const panel=byId('shopping-panel');if(!panel.open)panel.showModal();}
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-shop-action],[data-shop-open],[data-shop-category]');
  if(!button)return;
  if(button.dataset.shopCategory){byId('book-category').value=button.dataset.shopCategory;filterCatalogue();return;}
  if(button.dataset.shopOpen){openShoppingPanel(button.dataset.shopOpen);return;}
  const key=button.dataset.shopAction,id=button.dataset.shopId;
  const item=catalogue.find(p=>p.id===id);
  if(!item||key==='bag'&&!canPurchase(item)&&!shopLists.bag.includes(id))return;
  if(!toggleShopItem(key,id)){const msg=key==='compare'?'Compare up to 3 books. Remove one first.':key==='bag'?'Your shopping bag is full.':'Your saved list is full.';if(byId('shopping-panel').open)byId('shopping-panel-info').textContent=msg;shopFeedback(msg);return;}
  saveShopLists();updateShopControls();
  if(byId('shopping-panel').open&&shoppingPanelKind===key){renderShoppingPanel();byId('shopping-panel-close').focus({preventScroll:true});}
  shopFeedback(shopLists[key].includes(id)?(key==='bag'?'Added to shopping bag':key==='saved'?'Book saved':'Added to comparison'):(key==='bag'?'Removed from bag':key==='saved'?'Book removed':'Removed from comparison'));
});
byId('shopping-panel-close').addEventListener('click',()=>byId('shopping-panel').close());
byId('shopping-panel-clear').addEventListener('click',()=>{shopLists[shoppingPanelKind]=[];saveShopLists();renderShoppingPanel();updateShopControls();});
window.addEventListener('storage',e=>{if(e.key===shopListsKey){shopLists=loadShopLists();updateShopControls();if(byId('shopping-panel').open)renderShoppingPanel();}});
function renderProductShopping(product){
  const actions=byId('product-shop-actions');
  actions.hidden=!product;
  const bar=byId('mobile-purchase-bar');
  bar.hidden=!canPurchase(product);
  if(!product){actions.replaceChildren();return;}
  const share=element('button','Share book','shop-card-action');share.type='button';
  share.addEventListener('click',async()=>{
    const url=new URL(bookUrl(product),location.origin).href;
    try{if(navigator.share){await navigator.share({title:product.title,url});return;}if(navigator.clipboard){await navigator.clipboard.writeText(url);shopFeedback('Book link copied');return;}}catch(e){if(e?.name==='AbortError')return;}
    const link=element('a','Open shareable book link');link.href=url;link.className='shop-card-action';share.replaceWith(link);link.focus();
  });
  const compare=element('button','Open comparison','shop-card-action');compare.type='button';compare.dataset.shopOpen='compare';
  const saved=element('button','Saved books','shop-card-action');saved.type='button';saved.dataset.shopOpen='saved';
  const bag=element('button','Shopping bag','shop-card-action');bag.type='button';bag.dataset.shopOpen='bag';
  actions.replaceChildren(...(canPurchase(product)?[shopActionButton('bag',product)]:[]),shopActionButton('saved',product),shopActionButton('compare',product),compare,saved,bag,share);
  renderMobilePurchase(product);
}
function renderMobilePurchase(product){
  const can=canPurchase(product);
  byId('mobile-purchase-bar').hidden=!can;
  byId('product-request-link').hidden=!can;
  if(!can)return;
  byId('mobile-purchase-price').textContent=displayPrice(product.amountMinor,product.currency);
  byId('mobile-purchase-action').textContent=methods.length?'Buy now':'Request payment link';
}
byId('mobile-purchase-action').addEventListener('click',()=>{
  if(!canPurchase(detailProduct))return;
  if(methods.length){payBookButton.click();return;}
  byId('payment-link-request').scrollIntoView({block:'start'});
  byId('payment-link-request').querySelector('input').focus({preventScroll:true});
});

let quickPreviewProduct;
function quickPreviewImage(kind){
  if(!quickPreviewProduct)return;
  const img=byId('quick-preview-image'),source='./'+(kind==='cover'?'covers':'previews')+'/'+encodeURIComponent(quickPreviewProduct.id)+'.jpg';
  img.hidden=false;byId('quick-preview-status').textContent='';img.alt=quickPreviewProduct.title+' — '+(kind==='cover'?'Front cover':'Sample pages');img.src=source;
  byId('quick-preview-original').href=source;byId('quick-preview-original').hidden=false;
  byId('quick-preview-cover').setAttribute('aria-pressed',String(kind==='cover'));
  byId('quick-preview-sample').setAttribute('aria-pressed',String(kind!=='cover'));
}
function openQuickPreview(product){
  quickPreviewProduct=product;
  byId('quick-preview-title').textContent=product.title;
  byId('quick-preview-details').href=bookUrl(product);
  quickPreviewImage('sample');
  const panel=byId('quick-book-preview');if(!panel.open)panel.showModal();
}
byId('quick-preview-close').addEventListener('click',()=>byId('quick-book-preview').close());
byId('quick-preview-cover').addEventListener('click',()=>quickPreviewImage('cover'));
byId('quick-preview-sample').addEventListener('click',()=>quickPreviewImage('sample'));
byId('quick-preview-image').addEventListener('error',()=>{byId('quick-preview-image').hidden=true;byId('quick-preview-original').hidden=true;byId('quick-preview-status').textContent='This preview is temporarily unavailable.';});
function productCard(product) {
  const bundle = isCollection(product);
  const card = element('article', null, bundle ? 'bundle' : 'book-card');
  card.dataset.book = product.id;
  const cardActions=element('div',null,'shop-card-actions');cardActions.append(...(canPurchase(product)?[shopActionButton('bag',product)]:[]),shopActionButton('saved',product),shopActionButton('compare',product));
  const description = element('div', null, bundle ? 'bundle-meta' : 'book-meta');
  const price = element('span', null, 'price');
  renderPrice(price, product);
  const action = element('a', bundle ? 'View bundle' : 'View book', 'button');
  action.href = bookUrl(product);
  action.setAttribute('aria-label', action.textContent + ' · ' + product.title);

  const purchase = element('div', null, 'purchase');
  if (!canPurchase(product)) price.classList.add('pending-price');
  purchase.append(price, action);
  const heading = element('h4');
  const title = element('a', product.title, 'book-title-button');
  title.href = bookUrl(product);
  heading.append(title);
  if (product.collection === 'hindi-letters') {
    const label = element('p', ({swar:'हिंदी के स्वर',vyanjan:'हिंदी के व्यंजन',barakhadi:'बारहखड़ी',ginti:'गिनती'})[product.id] || 'हिंदी सीखें', 'hindi-name');
    label.lang = 'hi';
    description.append(label);
  }
  description.append(heading, element('p', product.age, 'detail'));
  if (['hindi-letters', 'classics', ...hindiCollections].includes(product.collection)) {
    description.append(element('p', descriptions[product.id], 'synopsis'));
  }
  if (bundle) {
    const mosaic=element('a',null,'bundle-card-mosaic');mosaic.href=bookUrl(product);mosaic.setAttribute('aria-label','Explore '+product.title);
    const members=bundleMembers(product).filter(m=>m.id).slice(0,4);
    mosaic.append(...members.map(m=>shopCover(m.id)));
    description.append(element('p',product.bookCount+' digital books','bundle-count'),cardActions);
    if(members.length)card.append(mosaic);
    card.append(description, purchase);
  } else {
    const art = element('a', null, 'book-art');
    art.href = bookUrl(product);
    art.setAttribute('aria-label', 'Open ' + product.title);

    const image = element('img');
    image.src = './covers/' + product.id + '.jpg';
    image.width = 438;
    image.height = 620;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.alt = '';
    art.append(image);
    const preview = element('a', ['hindi-letters', ...hindiCollections].includes(product.collection) ? 'Preview two pages' : 'Preview contents', 'contents-preview');
    preview.href = './previews/' + product.id + '.jpg';
    preview.target = '_blank';
    preview.rel = 'noopener';
    preview.setAttribute('aria-label', 'Preview contents of ' + product.title);
    preview.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();openQuickPreview(product);});
    description.append(preview, cardActions, purchase);
    card.append(art, description);
  }
  return card;
}

function renderCatalogue(products, sampleVisible = false, drawings = 0) {
  drawingPageCount=Number.isSafeInteger(drawings) && drawings>0 ? 568 : 0;
  const feature=byId('drawing-edition');
  if (drawingPageCount > 0) {
    feature.setAttribute('aria-labelledby','drawing-title');
    if (!byId('drawing-count')) feature.innerHTML=`
          <div class="draw-feature">
            <a href="./drawing/" tabindex="-1" aria-hidden="true"><img width="518" height="733" src="./drawing/cover.webp" alt=""></a>
            <div><p class="draw-kind">FREE BOOK &nbsp; / &nbsp; <span id="drawing-count">568</span> PAGES</p>
              <h3 id="drawing-title">Kids’ Drawing &amp; Colouring</h3>
              <p lang="hi">चित्र बनाओ, रंग भरो</p>
              <p>Choose from 562 activities in Hindi and English. Trace a peacock, finish a butterfly or draw your own picture.</p>
              <a class="draw-open" href="./drawing/">Read free <span aria-hidden="true">→</span></a>
              <a class="draw-pdf" download href="./drawing/EkGuru-Kids-Drawing-Lite.pdf">Download PDF · 34.7 MB</a>
              <a class="draw-pdf" download href="./drawing/EkGuru-Kids-Drawing-A4.pdf">Print A4 · 70.9 MB</a>
            </div>
          </div>
        `;
    byId('drawing-count').textContent=String(drawingPageCount);
  } else {
    feature.hidden=true;
    feature.removeAttribute('aria-labelledby');
    feature.replaceChildren();
  }
  const visible = id => id === '01' ? sampleVisible : products.some(item => item.id === id);
  for (const node of document.querySelectorAll('[data-listing]')) node.hidden = !visible(node.dataset.listing);
  catalogue = products;
  const trust=document.querySelector('.store-trust span');
  if(trust)trust.textContent=products.some(p=>p.id==='classic-16'&&p.pdfDownload===true)
    ?'Read online · Classic 16 PDFs also downloadable':'Read online · No paid PDF downloads';
  const letters = products.filter(p => p.collection === 'hindi-letters');
  const classics = products.find(p => p.id === 'classic-16');
  byId('letter-books').replaceChildren(...letters.map(productCard));
  byId('hindi-letters').hidden = !letters.length;
  byId('classic-set').replaceChildren(...(classics ? [productCard(classics)] : []));
  byId('classic-set').hidden = !classics;
  const hero = byId('book-covers');
  const art = [...letters, ...products.filter(p => !isCollection(p) && !letters.includes(p))].slice(0, 2);
  hero.replaceChildren(...art.map(p => {
    const img = element('img');
    img.src = './covers/' + p.id + '.jpg';
    img.alt = '';
    img.width = 438;
    img.height = 620;
    return img;
  }));
  hero.hidden = !art.length;
  catalogue = products;
  sampleInCatalogue = sampleVisible;
  byId('store-filters').hidden = !(products.length || sampleVisible || drawingPageCount);
  document.dispatchEvent(new CustomEvent('ekguru:book-catalogue', { detail: products }));
  const bundle = products.find(product => product.id === 'bundle');
  const books = products.filter(product => /^\d\d$/.test(product.id) && product.id !== '01' && product.collection!=='ages-3-6' && !letters.includes(product));
  const olderBooks = products.filter(product => product.collection === 'ages-3-6' && !letters.includes(product));
  const known=new Set([...letters,...books,...olderBooks,bundle,classics].filter(Boolean).map(p=>p.id));
  for (const id of hindiCollections) {
    const titles = products.filter(p => p.collection === id);
    titles.forEach(book => known.add(book.id));
    byId(id+'-books').replaceChildren(...titles.map(productCard));
    byId(id).hidden = !titles.length;
  }
  const other=products.filter(p=>!known.has(p.id)&&p.id!=='01');
  byId('other-books').replaceChildren(...other.map(productCard));
  byId('book-search-suggestions').replaceChildren(...[...new Set(products.map(p=>p.title).filter(Boolean))].map(title=>{const option=element('option');option.value=title;return option;}));
  byId('browse-ages-3-6').hidden = !olderBooks.length;
  const requestable = products.filter(canPurchase);
  productPicker.replaceChildren(new Option('Choose a book or bundle', ''),
    ...requestable.map(product => new Option(product.title, product.id)));
  requestButton.hidden = !requestable.length;
  byId('bundle').replaceChildren(...(bundle ? [productCard(bundle)] : []));
  byId('books').replaceChildren(...books.map(productCard));
  byId('ages-0-3').hidden = !bundle && !books.length;
  byId('books-ages-3-6').replaceChildren(...olderBooks.map(productCard));
  byId('ages-3-6').hidden = !olderBooks.length;
  filterCatalogue();
  updateShopControls();
  if (!activeOrder && [...hindiCollections,'drawing-edition'].includes(location.hash.slice(1))) {
    const target = byId(location.hash.slice(1));
    if (!target.hidden) target.scrollIntoView();
  }
  if (!activeOrder && location.hash === '#classic-set' && classics) byId('classic-set').scrollIntoView();
  if (!activeOrder && location.hash === '#hindi-letters' && letters.length) byId('hindi-letters').scrollIntoView();
  if (scrollToOlderBooks && olderBooks.length) {
    scrollToOlderBooks = false;
    byId('ages-3-6').scrollIntoView();
  }
  if (products.length && (openBookOnLoad || (openRequestOnLoad && requestable.length))) {
    const linkedProduct = openBookOnLoad && products.find(product => product.id === linkedBook);
    if (linkedProduct || openRequestOnLoad) openBookDetails(linkedProduct || undefined);
    else if (openBookOnLoad) { byId('catalogue-status').textContent = 'The requested book is not currently listed. Browse available titles below.'; }
    openBookOnLoad = false;
    openRequestOnLoad = false;
  }
}

// The public response contains only visible cards, gateway names and currency quotes.
const shelfKey='ekguru:public-books:20261221.1';
async function shelfRequest(force) {
  const fresh=request('/catalog?localPrices=1'+(force?'&refresh=1':''),{cache:force?'no-store':'default'}).then(data=>{
    if(!Array.isArray(data.products)||!Array.isArray(data.gateways))throw new Error('catalogue_invalid');
    try{sessionStorage.setItem(shelfKey,JSON.stringify({saved:Date.now(),data}));}catch{}
    return data;
  });
  if(!force && !local){
    try{
      const previous=JSON.parse(sessionStorage.getItem(shelfKey));
      const age=Date.now()-previous.saved;
      if(age>=0 && age<30000 && Array.isArray(previous.data?.products) && Array.isArray(previous.data?.gateways)){
        fresh.catch(()=>{});
        return previous.data;
      }
    }catch{}
  }
  return fresh;
}
const shelfTitle=document.title;
const storeMeta=document.querySelector('meta[name="description"]');
const initialCopy=storeMeta.content;
function bookMeta(item) {
  const available=item?[item]:catalogue;
  const entries=available.filter(p=>Object.hasOwn(edition,p.id)).map(p=>{
    const e=edition[p.id];
    const url=new URL(bookUrl(p),location.origin).href;
    return {'@type':'Book','@id':url+'#book',url,name:e.title,alternativeHeadline:e.subtitle,
      image:new URL('/books/covers/'+p.id+'.jpg',location.origin).href,description:e.paras.join(' '),
      numberOfPages:e.pages,inLanguage:['hi','en'],bookFormat:'https://schema.org/EBook',
      creator:{'@type':'Person',name:'Prakash'},publisher:{'@type':'Organization',name:'EkGuru'},
      ...(canPurchase(p)?{offers:{'@type':'Offer',url,priceCurrency:p.currency||'USD',price:(p.amountMinor/100).toFixed(2)}}:{})};
  });
  let schema=byId('ekguru-books-schema');
  if(!schema){schema=element('script');schema.id='ekguru-books-schema';schema.type='application/ld+json';document.head.append(schema);}
  schema.textContent=JSON.stringify({'@context':'https://schema.org','@graph':entries});
  document.title=item?(edition[item.id]?.title||item.title)+' | EkGuru Books':shelfTitle;
  storeMeta.content=item?(edition[item.id]?.paras[0]||descriptions[item.id]||initialCopy):initialCopy;
  document.querySelector('link[rel=canonical]').href=new URL(item?bookUrl(item):'/books/',location.origin).href;
}
function showShelf() {
  if(!detailsDialog.classList.contains('store-product-page'))return;
  detailsDialog.classList.remove('store-product-page');
  if(detailsDialog.open)detailsDialog.close();
  document.querySelector('main.shop-wrap').hidden=false;
  detailProduct=undefined;
  restoreCatalogueCurrency();
  bookMeta(null);
  const top=history.state?.shelfY||0;
  window.scrollTo(0,top);
}
function backToShelf(){
  if(activeOrder||razorpayLink){location.assign('/books/');return;}
  history.pushState({shelfY:history.state?.shelfY||0},'','/books/');
  showShelf();
}
// Use the already visible book data for same-tab navigation. Regular links still work in a new tab.
document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||activeOrder||razorpayLink||dialog.open||byId('payment-link-request').hasAttribute('aria-busy'))return;
  const link=event.target.closest('a[href]');
  if(!link||link.target||link.hasAttribute('download'))return;
  const dest=new URL(link.href,location.href);
  if(dest.origin!==location.origin||dest.pathname!=='/books/'||dest.hash)return;
  if(!dest.search && link.closest('#product-breadcrumb')){event.preventDefault();backToShelf();return;}
  if(!/^\?book=[a-z0-9-]+$/.test(dest.search))return;
  const item=catalogue.find(p=>p.id===dest.searchParams.get('book'));
  if(!item)return;
  event.preventDefault();
  if(byId('shopping-panel').open)byId('shopping-panel').close();
  const shelfY=detailsDialog.classList.contains('store-product-page')?history.state?.shelfY||0:window.scrollY;
  history.replaceState({...history.state,shelfY},'',location.href);
  history.pushState({shelfY},'',dest.href);
  openBookDetails(item);
});
window.addEventListener('popstate',()=>{
  if(activeOrder||razorpayLink||!catalogue.length)return;
  if(dialog.open){if(submitting)return;dialog.close();}
  const id=new URL(location.href).searchParams.get('book');
  const item=catalogue.find(p=>p.id===id);
  if(!item)showShelf();
  else if(item.id!==detailProduct?.id)openBookDetails(item);
});

async function loadCatalogue(force=true) {
  const message = byId('catalogue-status');
  message.textContent = 'Loading books…';
  byId('catalogue-skeleton').hidden=false;
  byId('retry-catalogue').hidden = true;
  try {
    const { products, gateways, fx, sampleVisible, drawingPages, cartCheckout } = await shelfRequest(force);
    for(const p of products){
      if(isCollection(p))p.age=String(p.age||'').replace(/PDF books|PDFs/g,'online books');
    }
    cartCheckoutEnabled = cartCheckout === true;
    methods = gateways.filter(gateway => Object.hasOwn(names, gateway) && (!razorpayLink || gateway === 'razorpay'));
    loadCurrencies(fx);
    renderCatalogue(products, sampleVisible === true, drawingPages);
    if(!detailsDialog.open)bookMeta(null);
    message.textContent = linkedBook && !activeOrder && !products.some(p=>p.id===linkedBook) ? 'The requested book is not currently listed. Browse available titles below.' : products.length || sampleVisible === true ? '' : 'There are no books available right now.';
  } catch {
    methods = [];
    cartCheckoutEnabled=false;
    loadCurrencies();
    renderCatalogue([]);
    message.textContent = 'The bookshop could not load. Please reload to see available titles.';
    byId('retry-catalogue').hidden = false;
  } finally {byId('catalogue-skeleton').hidden=true;}
}

function showPhone() {
  const required = gatewayField.value === 'cashfree';
  byId('phone-label').hidden = !required;
  phoneField.required = required;
}

const scripts = new Map();
function loadGateway(gateway) {
  if (!scripts.has(gateway)) {
    const promise = new Promise((resolve, reject) => {
      const script = element('script');
      script.src = sdk[gateway];
      const timer = setTimeout(() => {
        script.remove();
        reject(new Error('gateway_unavailable'));
      }, 10000);
      script.onload = () => { clearTimeout(timer); resolve(); };
      script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error('gateway_unavailable')); };
      document.head.append(script);
    }).catch(error => { scripts.delete(gateway); throw error; });
    scripts.set(gateway, promise);
  }
  return scripts.get(gateway);
}

function readOrderToken(id) {
  try { return sessionStorage.getItem('ekguru-pdf-' + id); } catch { return null; }
}

function saveOrderToken({ id, access }) {
  try { sessionStorage.setItem('ekguru-pdf-' + id, access); } catch {
    // Keep the checkout usable. The same-page receipt can use the token in memory.
  }
}

function showVerifiedReceipt(result) {
  const bill=result.paid===true?result.receipt:null;
  const billing=byId('receipt-billing');
  billing.hidden=!bill||!Array.isArray(bill.items);
  byId('receipt-billing-items').replaceChildren();
  if(!billing.hidden){
    const money=(minor,currency)=>{const fmt=new Intl.NumberFormat(undefined,{style:'currency',currency});return fmt.format(minor/10**fmt.resolvedOptions().maximumFractionDigits)+' '+currency;};
    for(const item of bill.items)byId('receipt-billing-items').append(element('li',item.title+' · '+money(item.amountMinor,bill.baseCurrency)+' · '+item.bookCount+' book'+(item.bookCount===1?'':'s')));
    byId('receipt-billing-subtotal').textContent='Subtotal: '+money(bill.subtotalMinor,bill.baseCurrency);
    byId('receipt-billing-total').textContent='Total paid: '+money(bill.totalMinor,bill.currency);
  }
  if(Array.isArray(result.purchasedProductIds)&&result.paid===true){
    const bought=new Set(result.purchasedProductIds);shopLists.bag=shopLists.bag.filter(id=>!bought.has(id));saveShopLists();updateShopControls();
    try{const saved=JSON.parse(sessionStorage.getItem(cartAttemptStorage)||'null');if(saved?.requestId===activeOrder?.id)sessionStorage.removeItem(cartAttemptStorage);}catch{}
    if(cartAttempt?.requestId===activeOrder?.id)cartAttempt=null;
  }
  if (result.productTitle) byId('receipt-heading').textContent = 'Order for ' + result.productTitle;
  const message = byId('receipt-message');
  const downloads = Array.isArray(result.downloads) ? result.downloads : [];
  if (!downloads.length) {
    message.textContent = 'Payment confirmed. Your private links are unavailable. Contact EkGuru with your order reference for help.';
    return;
  }
  if (result.emailStatus === 'sent' || result.emailSent) {
    message.textContent = 'Payment confirmed. We’ve also emailed your book links and reading code.';
  } else if (result.emailStatus === 'unavailable') {
    message.textContent = 'Payment confirmed. Save your reading code and links below. Contact EkGuru if you need email delivery.';
  } else {
    message.textContent = 'Payment confirmed. Use your code below to read while we send your email.';
  }
  byId('receipt-code').textContent=result.readingCode?'Reading code · '+result.readingCode:'Check your receipt for your private code.';
  byId('downloads').replaceChildren(...downloads.map(({ title, url }) => {
    const link = element('a', 'Read online · ' + title, 'button');
    link.href = url;
    link.rel='noopener noreferrer';link.target='_blank';
    const item = element('li');
    item.append(link);
    return item;
  }));
  byId('receipt-download-heading').hidden = downloads.length === 1;
  byId('receipt-downloads').hidden = false;
}

async function showReceipt() {
  const order = activeOrder;
  if (!order || order.checking || order.verified) return;
  const message = byId('receipt-message');
  const check = byId('check-payment');
  const heading = byId('receipt-heading');
  heading.textContent = order.title ? 'Order for ' + order.title : 'Your order';
  byId('receipt-order-id').textContent = order.id;
  byId('receipt').hidden = false;
  check.hidden = true;
  heading.focus();
  byId('receipt').scrollIntoView({block:'start'});
  if (!order.token) {
    message.textContent = 'If you completed payment, look for the book access email at the address you used at checkout.';
    return;
  }
  order.checking = true;
  message.textContent = 'Checking your payment…';
  let checked = false;
  const deadline = Date.now() + 30000;
  try {
    for (const delay of [0, 650, 1100, 1800, 2800, 5000, 8000]) {
      if (Date.now() + delay >= deadline) break;
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      if (activeOrder !== order) return;
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      try {
        const result = await request('/orders/' + encodeURIComponent(order.id), {
          headers: { Authorization: 'Bearer ' + order.token }, signal: AbortSignal.timeout(Math.min(10000, remaining)),
        });
        if (activeOrder !== order) return;
        checked = true;
        if (!order.title && result.productTitle) {
          order.title = result.productTitle;
          heading.textContent = 'Order for ' + order.title;
        }
        if (result.paid === true) {
          showVerifiedReceipt(result);
          order.verified = true;
          return;
        }
      } catch (error) {
        if (error.message === 'order_unavailable') break;
      }
    }
    if (activeOrder !== order) return;
    message.textContent = checked
      ? 'We’re still waiting for payment confirmation. If you completed payment, check again in a moment. Your private links will also arrive by email once payment is confirmed.'
      : 'We couldn’t check your payment right now. Try again in a moment, or look for your book receipt if you completed payment.';
    check.hidden = false;
  } finally {
    order.checking = false;
  }
}

function recordOrder(order, title) {
  if(detailsDialog.classList.contains('store-product-page')){detailsDialog.close();detailsDialog.classList.remove('store-product-page');document.querySelector('main.shop-wrap').hidden=false;}
  activeOrder = { id: order.id, token: order.access, title };
  byId('receipt').hidden = true;
  byId('receipt-downloads').hidden = true;
  byId('receipt-billing').hidden = true;
  byId('downloads').replaceChildren();
  byId('receipt-code').textContent='';
  history.replaceState(null, '', '?order=' + encodeURIComponent(order.id));
  return activeOrder;
}

function getCartAttempt(product,currency,gateway,chargeMinor){
  // Keep an ambiguous/retried checkout bound to its original order ID.
  // Only product IDs, quote and random request keys are persisted, never customer details.
  const fingerprint=JSON.stringify([product.productIds,product.amountMinor,currency,gateway,chargeMinor]);
  if(!cartAttempt){try{cartAttempt=JSON.parse(sessionStorage.getItem(cartAttemptStorage)||'null');}catch{}}
  // Reuse the same ID even if the bag or quote changes. The server rejects changed payloads for any existing order.
  if(!cartAttempt){
    cartAttempt={fingerprint,requestId:crypto.randomUUID(),requestKey:crypto.randomUUID()+crypto.randomUUID()};
    try{sessionStorage.setItem(cartAttemptStorage,JSON.stringify(cartAttempt));}catch{}
  }
  return {requestId:cartAttempt.requestId,requestKey:cartAttempt.requestKey};
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const fields = Object.fromEntries(new FormData(form));
  const product = selected;
  const currency = displayCurrency.value;
  const chargeMinor = quote(product.amountMinor, currency, product.currency).amount;
  const message = byId('checkout-status');
  submitting = true;
  renderCheckout();
  message.textContent = 'Opening secure payment…';
  try {
    await loadGateway(fields.gateway);
    const cart=Array.isArray(product.productIds);
    if(cart&&!cartCheckoutEnabled)throw new Error('cart_checkout_unavailable');
    const purchase=cart?{productIds:product.productIds,...getCartAttempt(product,currency,fields.gateway,chargeMinor)}:{productId:product.id};
    const order = await request(cart?'/cart-orders':'/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, ...purchase, amountMinor: product.amountMinor, currency, chargeMinor }),
    });
    const orderCurrency = order.currency || (currency === 'USD' ? 'USD' : undefined);
    const orderAmount = order.amountMinor ?? (currency === 'USD' ? product.amountMinor : undefined);
    if (orderCurrency !== currency || orderAmount !== chargeMinor) throw new Error('price_changed');
    saveOrderToken(order);
    if(order.alreadyPaid===true){dialog.close();recordOrder(order,product.title);void showReceipt();return;}
    if (order.gateway === 'cashfree') {
      const result = await window.Cashfree({ mode: order.mode }).checkout({ paymentSessionId: order.sessionId, redirectTarget: '_self' });
      if (result?.error) throw new Error('gateway_unavailable');
    } else {
      dialog.close();
      const receipt = recordOrder(order, product.title);
      const checkReturnedOrder = () => {
        if (activeOrder === receipt) void showReceipt();
      };
      const checkout = new window.Razorpay({
        key: order.keyId, order_id: order.providerId, amount: orderAmount, currency: orderCurrency,
        name: 'EkGuru', description: product.title,
        prefill: { name: fields.name, email: fields.email },
        handler: checkReturnedOrder,
        modal: { ondismiss: checkReturnedOrder },
      });
      checkout.open();
    }
  } catch (error) {
    if (!dialog.open) dialog.showModal();
    if(product.productIds){
      const rejected=['invalid_cart','invalid_customer','product_unavailable','price_changed','quote_changed','currency_unavailable','unsupported_currency','overlapping_cart','product_temporarily_unavailable','cart_checkout_unavailable','invalid_catalogue'];
      if(error.message==='cart_request_conflict'||error.message==='cart_creation_pending')message.textContent='This checkout may already exist. Keep the same cart, currency and customer details to retry. If payment was attempted, contact support before starting another order.';
      else if(rejected.includes(error.message)){message.textContent='The cart, price or availability changed. Close checkout, refresh the catalogue and review your bag before paying. The existing retry ID will be preserved.';}
      else message.textContent='We could not confirm checkout creation. Retry with the same details; do not start a second order.';
    } else if (['product_unavailable', 'price_changed', 'quote_changed', 'currency_unavailable', 'unsupported_currency'].includes(error.message)) {
      dialog.close();
      await loadCatalogue();
      if (detailsDialog.classList.contains('store-product-page')) {
        const refreshed = catalogue.find(item => item.id === detailProduct?.id);
        if (!refreshed) { location.assign('/books/'); return; }
        renderBookDetails(refreshed, true);
        byId('payment-link-status').textContent = 'Availability or pricing has changed. Check the current total before paying.';
        byId('book-details-title').scrollIntoView();
      } else {
        byId('catalogue-status').textContent = 'Availability or pricing has changed. Choose an available book to see its current total.';
        byId('catalogue-heading').scrollIntoView();
      }
    } else if (error.message === 'invalid_customer') {
      message.textContent = 'Check your name, email and phone number, then try again.';
    } else {
      message.textContent = 'Checkout is temporarily unavailable. Please try again.';
    }
  } finally {
    submitting = false;
    renderCheckout();
  }
});

gatewayField.addEventListener('change', renderCheckout);
byId('close-checkout').addEventListener('click', () => { if (!submitting) dialog.close(); });
dialog.addEventListener('cancel', event => { if (submitting) event.preventDefault(); });
requestButton.addEventListener('click', () => openBookDetails());
productPicker.addEventListener('change', () => {
  renderBookDetails(catalogue.find(product => product.id === productPicker.value));
});
byId('close-book-details').addEventListener('click', () => {
  if (!byId('payment-link-request').hasAttribute('aria-busy')) {
    if (detailsDialog.classList.contains('store-product-page')) backToShelf();
    else detailsDialog.close();
  }
});
detailsDialog.addEventListener('cancel', event => {
  if (byId('payment-link-request').hasAttribute('aria-busy')) event.preventDefault();
});
function restoreCatalogueCurrency() {
  if (detailsDialog.open && !dialog.open) {
    byId('book-details-currency').append(byId('currency-options'));
    renderCurrencyStatus();
  } else if (!detailsDialog.open && !dialog.open) {
    byId('catalogue-currency').append(byId('currency-options'));
    renderCurrencyStatus();
  }
}
detailsDialog.addEventListener('close', restoreCatalogueCurrency);
dialog.addEventListener('close', restoreCatalogueCurrency);
payBookButton.addEventListener('click', () => {
  if (!canPurchase(detailProduct) || !methods.length || byId('payment-link-request').hasAttribute('aria-busy')) return;
  if (!detailsDialog.classList.contains('store-product-page')) detailsDialog.close();
  openCheckout(detailProduct);
});
byId('retry-catalogue').addEventListener('click', loadCatalogue);
byId('check-payment').addEventListener('click', () => void showReceipt());
void loadCatalogue(false);
if (activeOrder) void showReceipt();
