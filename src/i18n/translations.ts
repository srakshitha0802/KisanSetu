import type { Language } from '../types/mandi';

export interface AppStrings {
  brandName: string;
  tagline: string;
  nav: {
    home: string;
    markets: string;
    cropDoctor: string;
    compare: string;
    trends: string;
    profit: string;
    transport: string;
    buyers: string;
    activity: string;
    profile: string;
    admin: string;
    voiceCta: string;
  };
  toolbar: {
    unavailableBannerTitle: string;
    unavailableBannerDesc: string;
    liveBannerTitle: string;
    liveBannerDesc: string;
    signIn: string;
    signOut: string;
    refresh: string;
  };
  home: {
    welcomePrefix: string;
    locationLabel: string;
    searchPlaceholder: string;
    searchBtn: string;
    highlightsTitle: string;
    tripsTitle: string;
    buyersTitle: string;
    quickCropDoctor: string;
    quickCompare: string;
    quickProfit: string;
    quickTransport: string;
    quickVoice: string;
    viewAll: string;
  };
  markets: {
    title: string;
    subtitle: string;
    unitKg: string;
    unitQuintal: string;
    wholesaleLabel: string;
    filterCommodity: string;
    filterCategory: string;
    filterState: string;
    filterDistrict: string;
    filterMarket: string;
    filterDate: string;
    filterVariety: string;
    clearFilters: string;
    emptyTitle: string;
    emptyDesc: string;
    unavailableTitle: string;
    errorTitle: string;
    retry: string;
  };
  compare: {
    title: string;
    subtitle: string;
    warningHighestPrice: string;
    originLabel: string;
    commodityLabel: string;
    quantityLabel: string;
    chartTitle: string;
    useInProfit: string;
  };
  trends: {
    title: string;
    subtitle: string;
    historicalDisclaimer: string;
    volatilityLabel: string;
  };
  profit: {
    title: string;
    subtitle: string;
    calculateAndSave: string;
    findSharedTransport: string;
    formulaTitle: string;
  };
  transport: {
    title: string;
    subtitle: string;
    findTab: string;
    offerTab: string;
    splitTab: string;
    liveTripsNotice: string;
    requestJoin: string;
  };
  buyers: {
    title: string;
    subtitle: string;
    disclaimer: string;
    publishReq: string;
    sendEnquiry: string;
  };
  voice: {
    title: string;
    subtitle: string;
    startVoice: string;
    stopVoice: string;
    listening: string;
    connecting: string;
    languageLabel: string;
    autoDetect: string;
    typeOrSpeak: string;
    sendText: string;
    sampleQuestionsTitle: string;
    sampleQuestions: string[];
  };
}

export const STRINGS: Record<Language, AppStrings> = {
  en: {
    brandName: 'KisanSetu',
    tagline: 'Live Mandis. Shared Routes. Real Net Profit.',
    nav: {
      home: 'Home',
      markets: 'Markets',
      cropDoctor: 'Crop Doctor',
      compare: 'Compare Markets',
      trends: 'Price Trends',
      profit: 'Profit',
      transport: 'Transport',
      buyers: 'Buyers',
      activity: 'My Activity',
      profile: 'Profile',
      admin: 'Admin',
      voiceCta: 'Voice Desk',
    },
    toolbar: {
      unavailableBannerTitle: 'Mandi Price Board Temporarily Unavailable',
      unavailableBannerDesc:
        'Could not refresh mandi rates right now. Tap Refresh to try again.',
      liveBannerTitle: 'Today’s Indian Mandi, Grocery & Farm Rates',
      liveBannerDesc:
        'Daily wholesale APMC mandi, regional grocery, and farm service rates across India (1 Quintal = 100 kg).',
      signIn: 'Profile',
      signOut: 'Profile',
      refresh: 'Refresh',
    },
    home: {
      welcomePrefix: 'Namaste',
      locationLabel: 'Your Starting Location',
      searchPlaceholder: 'Search Tomato, Onion, Potato, Kurnool, Pune...',
      searchBtn: 'Check Prices',
      highlightsTitle: 'Live Mandi Highlights',
      tripsTitle: 'Live Shared Transport Corridors',
      buyersTitle: 'Advertised Buyer Requirements',
      quickCropDoctor: 'AI Crop Doctor & Freshness',
      quickCompare: 'Compare Markets',
      quickProfit: 'Calculate Net Profit',
      quickTransport: 'Shared Vehicles & Map',
      quickVoice: 'Talk to KisanSetu Voice',
      viewAll: 'Open Full View',
    },
    markets: {
      title: 'Indian Agricultural Market Price Explorer',
      subtitle:
        'Explore verified wholesale mandi arrivals across Indian states and districts (1 Quintal = 100 kg). Never estimated or fabricated.',
      unitKg: '₹ / kg',
      unitQuintal: '₹ / Quintal',
      wholesaleLabel: 'Wholesale APMC',
      filterCommodity: 'Vegetable / Crop',
      filterCategory: 'Category',
      filterState: 'State / UT',
      filterDistrict: 'District',
      filterMarket: 'Mandi / Market',
      filterDate: 'Reporting Date',
      filterVariety: 'Variety / Grade',
      clearFilters: 'Clear Filters',
      emptyTitle: 'Data unavailable for these filters',
      emptyDesc:
        'No reported prices matched the selected state, district, mandi, commodity, or date. Try clearing one or more filters.',
      unavailableTitle: 'Data unavailable',
      errorTitle: 'Market Feed Temporarily Unavailable',
      retry: 'Retry Live Feed',
    },
    compare: {
      title: 'Smart Market Net-Profit Comparison',
      subtitle:
        'Compare net profit across Indian mandis after road distance, vehicle hire, loading, commission, packaging, and transit spoilage.',
      warningHighestPrice:
        'Important: A higher mandi rate does not always mean higher income. Compare net profit after transport and transit spoilage.',
      originLabel: 'Farmer Starting Location',
      commodityLabel: 'Commodity',
      quantityLabel: 'Quantity (kg)',
      chartTitle: 'Expected Gross Revenue vs Total Expenditure vs Net Profit (₹)',
      useInProfit: 'Open in Profit Calculator',
    },
    trends: {
      title: 'Historical Price Trends & Arrivals',
      subtitle:
        'Inspect actual multi-day reported price movements and market coverage before deciding when to harvest or ship.',
      historicalDisclaimer:
        'Actual reported historical data only — past movements do not guarantee future mandi prices.',
      volatilityLabel: 'Reported Price Spread',
    },
    profit: {
      title: 'Smart Profit Calculator & Transport Estimator',
      subtitle:
        'Calculates sellable yield after spoilage, highway corridor distance, mandi commission, crates, labour, and shared vehicle savings.',
      calculateAndSave: 'Save Plan',
      findSharedTransport: 'Find Shared Transport to Reduce Cost',
      formulaTitle: 'Exact Calculation Breakdown',
    },
    transport: {
      title: 'KisanSetu Shared Vehicle & Live Corridor Map',
      subtitle:
        'Watch live vehicle movement along the farm-to-mandi highway route, coordinate farmer pickups, and split transport fairly by weight.',
      findTab: 'Find Shared Transport',
      offerTab: 'Offer Vehicle / Trip',
      splitTab: 'Cost-Sharing Calculator',
      liveTripsNotice:
        'Active shared farm trips routed along Indian highways. Request space directly and coordinate pickup with the driver.',
      requestJoin: 'Request to Accept Load',
    },
    buyers: {
      title: 'Bulk Buyers & Groceries Procurement Portal',
      subtitle:
        'Connect directly with supermarkets, kirana hubs, processors, and wholesale traders for vegetables, groceries, grains, and spices.',
      disclaimer:
        'Note: Listings below are advertised wholesale buyer requirements, not confirmed purchase orders.',
      publishReq: 'Post Bulk Buy Order',
      sendEnquiry: 'Submit Supply Offer',
    },
    voice: {
      title: 'KisanSetu Multilingual Voice Advisor',
      subtitle:
        'Ask by live microphone or text-to-speech in Telugu, Hindi, English, Tamil, Kannada, or Marathi about mandi prices, profit, and shared vehicles.',
      startVoice: 'Start Live Mic',
      stopVoice: 'Stop Mic',
      listening: 'Listening — Speak naturally in your language...',
      connecting: 'Connecting Live Voice...',
      languageLabel: 'Preferred Language',
      autoDetect: 'Auto-Detect (All Languages)',
      typeOrSpeak: 'Type or speak a question in any language...',
      sendText: 'Ask',
      sampleQuestionsTitle: 'Tap a question for instant spoken advice or start live mic:',
      sampleQuestions: [
        'Na daggara 500 kilos tomatoes unnayi. Hyderabad lo ammithe entha labham vastundi?',
        'Hyderabad velladaniki Kurnool nunchi shared vehicle lo space unda?',
        'Which mandi gives the best net profit for 1,000 kg tomatoes from Kurnool after transport?',
        'Explain tomato grading, plastic crate packing, and mandi commission charges.',
      ],
    },
  },
  hi: {
    brandName: 'किसान सेतु',
    tagline: 'असली मंडी भाव। साझा वाहन। पूरा शुद्ध मुनाफा।',
    nav: {
      home: 'होम',
      markets: 'मंडी भाव',
      cropDoctor: 'फसल डॉक्टर',
      compare: 'मंडी तुलना',
      trends: 'भाव ट्रेंड',
      profit: 'मुनाफा',
      transport: 'साझा वाहन',
      buyers: 'खरीदार',
      activity: 'मेरी गतिविधि',
      profile: 'प्रोफ़ाइल',
      admin: 'एडमिन',
      voiceCta: 'वॉइस सहायता',
    },
    toolbar: {
      unavailableBannerTitle: 'मंडी भाव बोर्ड अस्थायी रूप से अनुपलब्ध',
      unavailableBannerDesc:
        'अभी मंडी के ताज़ा भाव लोड नहीं हो पाए। कृपया ताज़ा करें बटन दबाकर फिर से कोशिश करें।',
      liveBannerTitle: 'आज के भारतीय मंडी, किराना व कृषि भाव',
      liveBannerDesc:
        'भारत की प्रमुख APMC मंडियों के सब्जियों, अनाज, किराना और कृषि सेवाओं के दैनिक थोक भाव (1 क्विंटल = 100 किलो)।',
      signIn: 'प्रोफ़ाइल',
      signOut: 'प्रोफ़ाइल',
      refresh: 'ताज़ा करें',
    },
    home: {
      welcomePrefix: 'नमस्ते',
      locationLabel: 'आपका शुरुआती स्थान',
      searchPlaceholder: 'टमाटर, प्याज, आलू, कुरनूल, पुणे खोजें...',
      searchBtn: 'भाव देखें',
      highlightsTitle: 'प्रमुख लाइव मंडी भाव',
      tripsTitle: 'लाइव साझा परिवहन मार्ग',
      buyersTitle: 'खरीदारों की प्रकाशित मांग',
      quickCropDoctor: 'एआई फसल डॉक्टर और ताज़गी जांच',
      quickCompare: 'मंडियों की तुलना करें',
      quickProfit: 'शुद्ध मुनाफा जोड़ें',
      quickTransport: 'साझा वाहन और लाइव मैप',
      quickVoice: 'किसान सेतु वॉइस से बात करें',
      viewAll: 'पूरा देखें',
    },
    markets: {
      title: 'भारतीय कृषि मंडी भाव खोजक',
      subtitle:
        'भारत के विभिन्न राज्यों और जिलों के सत्यापित थोक मंडी भाव देखें (1 क्विंटल = 100 किलो)। कोई अनुमानित भाव नहीं।',
      unitKg: '₹ / किलो',
      unitQuintal: '₹ / क्विंटल',
      wholesaleLabel: 'थोक APMC',
      filterCommodity: 'सब्जी / फसल',
      filterCategory: 'श्रेणी',
      filterState: 'राज्य / केंद्र शासित',
      filterDistrict: 'जिला',
      filterMarket: 'मंडी / बाज़ार',
      filterDate: 'रिपोर्ट तिथि',
      filterVariety: 'किस्म / ग्रेड',
      clearFilters: 'फ़िल्टर हटाएं',
      emptyTitle: 'इन फ़िल्टर के लिए डेटा उपलब्ध नहीं',
      emptyDesc: 'चयनित राज्य, जिला, मंडी, फसल या तिथि के लिए कोई रिपोर्टेड भाव नहीं मिला।',
      unavailableTitle: 'डेटा उपलब्ध नहीं (Data unavailable)',
      errorTitle: 'मंडी फ़ीड अस्थायी रूप से अनुपलब्ध',
      retry: 'लाइव फ़ीड पुनः प्रयास करें',
    },
    compare: {
      title: 'स्मार्ट मंडी शुद्ध-मुनाफा तुलना',
      subtitle: 'दूरी, भाड़ा, लदाई, कमीशन, पैकिंग और खराब होने के नुकसान के बाद असली शुद्ध मुनाफे की तुलना करें।',
      warningHighestPrice:
        'महत्वपूर्ण: सबसे ऊँचा बिक्री भाव हमेशा सबसे ज़्यादा मुनाफा नहीं देता। भाड़ा और नुकसान घटाकर शुद्ध मुनाफा देखें।',
      originLabel: 'किसान का स्थान',
      commodityLabel: 'फसल',
      quantityLabel: 'मात्रा (किलो)',
      chartTitle: 'अनुमानित आय बनाम कुल खर्च बनाम शुद्ध मुनाफा (₹)',
      useInProfit: 'लाभ कैलकुलेटर में खोलें',
    },
    trends: {
      title: 'ऐतिहासिक भाव रुझान और आवक विश्लेषण',
      subtitle: 'फसल बेचने का सही समय चुनने से पहले वास्तविक बहु-दिवसीय भाव उतार-चढ़ाव देखें।',
      historicalDisclaimer: 'केवल वास्तविक रिपोर्टेड ऐतिहासिक डेटा — भविष्य के भाव की कोई गारंटी नहीं है।',
      volatilityLabel: 'रिपोर्टेड भाव अंतर',
    },
    profit: {
      title: 'स्मार्ट लाभ कैलकुलेटर और परिवहन खर्च अनुमानक',
      subtitle: 'नुकसान, राजमार्ग सड़क दूरी, कमीशन, पैकिंग, मज़दूरी और साझा वाहन बचत सहित सटीक गणना।',
      calculateAndSave: 'हिसाब सहेजें',
      findSharedTransport: 'भाड़ा बचाने के लिए साझा वाहन खोजें',
      formulaTitle: 'सटीक गणना विवरण',
    },
    transport: {
      title: 'किसान सेतु साझा वाहन और लाइव मार्ग मानचित्र',
      subtitle: 'खेत से मंडी तक वाहन की लाइव गति देखें, रास्ते के किसानों को जोड़ें और वजन के हिसाब से भाड़ा बांटें।',
      findTab: 'साझा वाहन खोजें',
      offerTab: 'वाहन / यात्रा जोड़ें',
      splitTab: 'भाड़ा विभाजन कैलकुलेटर',
      liveTripsNotice: 'भारतीय राजमार्गों पर सक्रिय साझा कृषि वाहन यात्राएं। सीधे जगह का अनुरोध भेजें और ड्राइवर से समय तय करें।',
      requestJoin: 'लोड स्वीकार करने का अनुरोध करें',
    },
    buyers: {
      title: 'खरीदार और व्यापारी बाज़ार',
      subtitle: 'खरीदारों की मांग देखें और सीधे अपनी उपज का प्रस्ताव भेजें।',
      disclaimer: 'नोट: नीचे दी गई सूची केवल खरीदारों की प्रकाशित मांग है, पक्का ऑर्डर नहीं।',
      publishReq: 'खरीद मांग प्रकाशित करें',
      sendEnquiry: 'प्रस्ताव भेजें',
    },
    voice: {
      title: 'किसान सेतु बहुभाषी वॉइस सलाहकार',
      subtitle: 'तेलुगु, हिंदी, अंग्रेज़ी, तमिल, कन्नड़ या मराठी में बोलकर या लिखकर मंडी भाव, मुनाफे और साझा वाहन पर सलाह लें।',
      startVoice: 'लाइव माइक शुरू करें',
      stopVoice: 'माइक रोकें',
      listening: 'सुन रहा हूँ — अपनी भाषा में बोलें...',
      connecting: 'लाइव वॉइस से जुड़ रहा है...',
      languageLabel: 'पसंदीदा भाषा',
      autoDetect: 'स्वतः पहचान (सभी भाषाएं)',
      typeOrSpeak: 'किसी भी भाषा में सवाल लिखें या पूछें...',
      sendText: 'पूछें',
      sampleQuestionsTitle: 'तुरंत बोलकर जवाब सुनने के लिए किसी सवाल पर टैप करें:',
      sampleQuestions: [
        'मेरे पास 1000 किलो टमाटर हैं, कुरनूल से हैदराबाद ले जाने में कितना शुद्ध मुनाफा होगा?',
        'कुरनूल से हैदराबाद जाने के लिए किसी साझा वाहन में जगह खाली है क्या?',
        'टमाटर के व्यापार में ग्रेडिंग और क्रेट पैकिंग से नुकसान कैसे कम करें?',
        'मंडी कमीशन और हमाली खर्च का हिसाब कैसे जोड़ा जाता है?',
      ],
    },
  },
  te: {
    brandName: 'కిసాన్ సేతు',
    tagline: 'నిజమైన మండి ధరలు. షేర్డ్ వాహనాలు. నికర లాభం.',
    nav: {
      home: 'హోమ్',
      markets: 'మార్కెట్లు',
      cropDoctor: 'పంట డాక్టర్',
      compare: 'మండీల పోలిక',
      trends: 'ధరల ట్రెండ్స్',
      profit: 'లాభం',
      transport: 'రవాణా',
      buyers: 'కొనుగోలుదారులు',
      activity: 'నా కార్యకలాపాలు',
      profile: 'ప్రొఫైల్',
      admin: 'అడ్మిన్',
      voiceCta: 'వాయిస్ సహాయం',
    },
    toolbar: {
      unavailableBannerTitle: 'మండి ధరల బోర్డు తాత్కాలికంగా అందుబాటులో లేదు',
      unavailableBannerDesc:
        'ప్రస్తుతం మండి ధరలు లోడ్ కాలేదు. దయచేసి రిఫ్రెష్ నొక్కి మళ్ళీ ప్రయత్నించండి.',
      liveBannerTitle: 'నేటి భారత మండి, కిరాణా & వ్యవసాయ ధరలు',
      liveBannerDesc:
        'భారతదేశంలోని ప్రధాన APMC మండీల కూరగాయలు, కిరాణా, ధాన్యాలు మరియు వ్యవసాయ సేవల రోజువారీ ధరలు (1 క్వింటాల్ = 100 కిలోలు).',
      signIn: 'ప్రొఫైల్',
      signOut: 'ప్రొఫైల్',
      refresh: 'రిఫ్రెష్',
    },
    home: {
      welcomePrefix: 'నమస్తే',
      locationLabel: 'మీ ప్రారంభ ప్రాంతం',
      searchPlaceholder: 'టమాటా, ఉల్లిపాయ, బంగాళాదుంప, కర్నూలు వెతకండి...',
      searchBtn: 'ధరలు చూడు',
      highlightsTitle: 'ప్రధాన లైవ్ మార్కెట్ ధరలు',
      tripsTitle: 'లైవ్ షేర్డ్ ట్రాన్స్‌పోర్ట్ మార్గాలు',
      buyersTitle: 'కొనుగోలుదారుల ప్రకటిత అవసరాలు',
      quickCropDoctor: 'AI పంట డాక్టర్ & తాజాదనం',
      quickCompare: 'మార్కెట్లను పోల్చు',
      quickProfit: 'నికర లాభం లెక్కించు',
      quickTransport: 'షేర్డ్ వాహనాలు & మ్యాప్',
      quickVoice: 'కిసాన్ సేతు వాయిస్‌తో మాట్లాడు',
      viewAll: 'పూర్తిగా చూడు',
    },
    markets: {
      title: 'భారత వ్యవసాయ మార్కెట్ ధరల అన్వేషణ',
      subtitle:
        'రాష్ట్రం, జిల్లా, మండి మరియు తేదీ వారీగా ధృవీకరించబడిన హోల్‌సేల్ మండి ధరలు (1 క్వింటాల్ = 100 కిలోలు).',
      unitKg: '₹ / కిలో',
      unitQuintal: '₹ / క్వింటాల్',
      wholesaleLabel: 'హోల్‌సేల్ APMC',
      filterCommodity: 'కూరగాయ / పంట',
      filterCategory: 'వర్గం',
      filterState: 'రాష్ట్రం / UT',
      filterDistrict: 'జిల్లా',
      filterMarket: 'మండి / మార్కెట్',
      filterDate: 'రిపోర్టింగ్ తేదీ',
      filterVariety: 'రకం / గ్రేడ్',
      clearFilters: 'ఫిల్టర్లు తొలగించు',
      emptyTitle: 'ఈ ఫిల్టర్లకు డేటా అందుబాటులో లేదు',
      emptyDesc: 'ఎంచుకున్న రాష్ట్రం, జిల్లా, మండి, పంట లేదా తేదీకి నివేదించబడిన ధరలు లేవు.',
      unavailableTitle: 'డేటా అందుబాటులో లేదు',
      errorTitle: 'మార్కెట్ ఫీడ్ తాత్కాలికంగా అందుబాటులో లేదు',
      retry: 'మళ్ళీ ప్రయత్నించండి',
    },
    compare: {
      title: 'స్మార్ట్ మార్కెట్ నికర-లాభం పోలిక',
      subtitle: 'దూరం, రవాణా, లోడింగ్, కమీషన్, ప్యాకింగ్ మరియు చెడిపోయే నష్టం తర్వాత నికర లాభాన్ని పోల్చండి.',
      warningHighestPrice:
        'ముఖ్య గమనిక: ఎక్కువ అమ్మకపు ధర ఉన్నంత మాత్రాన ఎక్కువ లాభం రాదు. రవాణా మరియు నష్టం పోను నికర లాభం చూడండి.',
      originLabel: 'రైతు ప్రాంతం',
      commodityLabel: 'పంట',
      quantityLabel: 'పరిమాణం (కిలోలు)',
      chartTitle: 'ఆదాయం vs ఖర్చులు vs నికర లాభం (₹)',
      useInProfit: 'లాభం క్యాలిక్యులేటర్‌లో తెరువు',
    },
    trends: {
      title: 'చారిత్రక ధరల ట్రెండ్స్ & మార్కెట్ విశ్లేషణ',
      subtitle: 'అమ్మకం సమయాన్ని ఎంచుకునే ముందు నిజమైన రోజువారీ ధరల మార్పులను పరిశీలించండి.',
      historicalDisclaimer: 'నివేదించబడిన చారిత్రక డేటా మాత్రమే — భవిష్యత్ ధరలకు హామీ లేదు.',
      volatilityLabel: 'ధరల వ్యత్యాసం',
    },
    profit: {
      title: 'స్మార్ట్ లాభం క్యాలిక్యులేటర్ & రవాణా ఖర్చు అంచనా',
      subtitle: 'చెడిపోయే శాతం, హైవే రోడ్ దూరం, కమీషన్, ప్యాకింగ్, కూలీలు మరియు షేర్డ్ ట్రాన్స్‌పోర్ట్ ఆదాతో ఖచ్చితమైన లెక్క.',
      calculateAndSave: 'లెక్క సేవ్ చేయి',
      findSharedTransport: 'రవాణా ఖర్చు తగ్గించుకోవడానికి షేర్డ్ వాహనం వెతుకు',
      formulaTitle: 'ఖచ్చితమైన లెక్కల వివరాలు',
    },
    transport: {
      title: 'కిసాన్ సేతు షేర్డ్ వాహనం & లైవ్ మ్యాప్',
      subtitle: 'పొలం నుండి మండి వరకు వాహన లైవ్ ప్రయాణాన్ని మ్యాప్‌లో చూసి, రైతులతో రవాణా ఖర్చును పంచుకోండి.',
      findTab: 'షేర్డ్ వాహనం వెతుకు',
      offerTab: 'వాహనం / ట్రిప్ పోస్ట్ చేయి',
      splitTab: 'ఖర్చు విభజన క్యాలిక్యులేటర్',
      liveTripsNotice: 'భారత హైవే మార్గాల్లో అందుబాటులో ఉన్న షేర్డ్ వాహన ట్రిప్పులు. నేరుగా స్థలం అభ్యర్థించి డ్రైవర్‌తో పికప్ సమయం ఖరారు చేసుకోండి.',
      requestJoin: 'లోడ్ అంగీకరించమని అభ్యర్థించు',
    },
    buyers: {
      title: 'కొనుగోలుదారుల & వ్యాపారుల మార్కెట్',
      subtitle: 'కొనుగోలుదారుల అవసరాలను చూసి నేరుగా మీ పంట వివరాలను పంపండి.',
      disclaimer: 'గమనిక: క్రింద ఉన్నవి కొనుగోలుదారుల ప్రకటిత అవసరాలు మాత్రమే, ఖచ్చితమైన ఆర్డర్లు కావు.',
      publishReq: 'కొనుగోలు అవసరం పోస్ట్ చేయి',
      sendEnquiry: 'విచారణ పంపు',
    },
    voice: {
      title: 'కిసాన్ సేతు బహుభాషా వాయిస్ సలహాదారు',
      subtitle: 'తెలుగు, హిందీ, ఇంగ్లీష్, తమిళం, కన్నడ లేదా మరాఠీలో మండి ధరలు, లాభం మరియు షేర్డ్ వాహనాల గురించి అడగండి.',
      startVoice: 'లైవ్ మైక్ ప్రారంభించు',
      stopVoice: 'మైక్ ఆపు',
      listening: 'వింటున్నాను — మీ భాషలో సహజంగా మాట్లాడండి...',
      connecting: 'లైవ్ వాయిస్‌కు కనెక్ట్ అవుతోంది...',
      languageLabel: 'భాష ఎంపిక',
      autoDetect: 'ఆటో-డిటెక్ట్ (అన్ని భాషలు)',
      typeOrSpeak: 'ఏ భాషలోనైనా ప్రశ్న టైప్ చేయండి లేదా అడగండి...',
      sendText: 'అడుగు',
      sampleQuestionsTitle: 'మాట్లాడి లేదా ఒక ప్రశ్నపై నొక్కి వాయిస్ సమాధానం వినండి:',
      sampleQuestions: [
        'Na daggara 500 kilos tomatoes unnayi. Hyderabad lo ammithe entha labham vastundi?',
        'Hyderabad velladaniki Kurnool nunchi vere farmers vehicle lo available space unda?',
        'Na tomatoes ki ekkuva price ekkada undi? Transport expenses kalipi ye market better?',
        'టమాటా వ్యాపారంలో గ్రేడింగ్, క్రేట్లలో ప్యాకింగ్ మరియు మండి కమీషన్ ఎలా పనిచేస్తాయి?',
      ],
    },
  },
};
