/**
 * SafeSteps Reviewed Question Templates
 *
 * CRITICAL CLINICAL SAFETY PRINCIPLE:
 * Question text comes strictly from reviewed, deterministic templates in this file.
 * The AI model is NEVER used to author or generate check-in nudges or follow-up questions.
 * This guarantees that follow-ups never make diagnostic claims or hallucinations.
 */

export interface QuestionTemplate {
  key: string;
  title: {
    en: string;
    ta: string;
    hi: string;
  };
  question: {
    en: string;
    ta: string;
    hi: string;
  };
  options: {
    better: {
      en: string;
      ta: string;
      hi: string;
    };
    same: {
      en: string;
      ta: string;
      hi: string;
    };
    worse: {
      en: string;
      ta: string;
      hi: string;
    };
  };
}

export const CHECK_IN_TEMPLATES: Record<string, QuestionTemplate> = {
  general_recovery: {
    key: 'general_recovery',
    title: {
      en: 'Recovery check-in',
      ta: 'உடல்நல மீட்பு பரிசோதனை',
      hi: 'स्वास्थ्य सुधार चेक-इन',
    },
    question: {
      en: 'How are you feeling today compared with when you last spoke with SafeSteps?',
      ta: 'கடைசியாக சேஃப்ஸ்டெப்ஸிடம் பேசியதை விட இன்று உங்கள் உடல்நிலை எப்படி உள்ளது?',
      hi: 'पिछली बार जब आपने सेफस्टेप्स से परामर्श लिया था, उसकी तुलना में आज आप कैसा महसूस कर रहे हैं?',
    },
    options: {
      better: {
        en: 'Feeling noticeably better, symptoms improving',
        ta: 'முன்னேற்றம் உள்ளது, அறிகுறிகள் குறைகின்றன',
        hi: 'काफी बेहतर महसूस हो रहा है, लक्षण कम हो रहे हैं',
      },
      same: {
        en: 'Symptoms are steady, no major shift',
        ta: 'அறிகுறிகள் மாறாமல் அப்படியே உள்ளன',
        hi: 'लक्षण स्थिर हैं, कोई बड़ा बदलाव नहीं',
      },
      worse: {
        en: 'Symptoms have worsened or feeling noticeably more unwell',
        ta: 'அறிகுறிகள் அதிகமாகியுள்ளன, உடல்நிலை மோசமாக உள்ளது',
        hi: 'लक्षण बढ़ गए हैं या तबियत ज्यादा खराब लग रही है',
      },
    },
  },
  fever_check: {
    key: 'fever_check',
    title: {
      en: 'Fever follow-up check',
      ta: 'காய்ச்சல் பரிசோதனை',
      hi: 'बुखार का फॉलो-अप',
    },
    question: {
      en: 'How is your fever today compared to yesterday?',
      ta: 'நேற்றை விட இன்று உங்கள் காய்ச்சல் எப்படி உள்ளது?',
      hi: 'कल की तुलना में आज आपका बुखार कैसा है?',
    },
    options: {
      better: {
        en: 'Fever has dropped and feeling more energetic',
        ta: 'காய்ச்சல் குறைந்துள்ளது, புத்துணர்ச்சியாக உள்ளது',
        hi: 'बुखार कम हुआ है और ऊर्जा महसूस हो रही है',
      },
      same: {
        en: 'Fever is persisting at roughly the same level',
        ta: 'காய்ச்சல் அதே அளவில் தொடர்கிறது',
        hi: 'बुखार लगभग उसी स्तर पर बना हुआ है',
      },
      worse: {
        en: 'Fever spiked or feeling noticeably worse with chills',
        ta: 'காய்ச்சல் அதிகரித்துள்ளது அல்லது நடுக்கம் உள்ளது',
        hi: 'बुखार बढ़ गया है या ठंड लगकर तबियत खराब लग रही है',
      },
    },
  },
  respiratory_check: {
    key: 'respiratory_check',
    title: {
      en: 'Breathing & cough follow-up',
      ta: 'சுவாசம் மற்றும் இருமல் பரிசோதனை',
      hi: 'सांस और खांसी का फॉलो-अप',
    },
    question: {
      en: 'How is your cough or breathing comfort today?',
      ta: 'இன்று உங்கள் இருமல் அல்லது சுவாசம் எப்படி உள்ளது?',
      hi: 'आज आपकी खांसी या सांस लेने में आराम कैसा है?',
    },
    options: {
      better: {
        en: 'Cough is easing and breathing feels comfortable',
        ta: 'இருமல் குறைந்து சுவாசம் இயல்பாக உள்ளது',
        hi: 'खांसी कम हो रही है और सांस सामान्य महसूस हो रही है',
      },
      same: {
        en: 'Cough or mild congestion continues unchanged',
        ta: 'இருமல் அல்லது சளி மாற்றம் இல்லாமல் தொடர்கிறது',
        hi: 'खांसी या हल्का कफ बिना बदलाव जारी है',
      },
      worse: {
        en: 'Cough has worsened or feeling increased breathlessness',
        ta: 'இருமல் அதிகமாகியுள்ளது அல்லது மூச்சுத்திணறல் உள்ளது',
        hi: 'खांसी बढ़ गई है या सांस फूलने की समस्या हो रही है',
      },
    },
  },
  pain_check: {
    key: 'pain_check',
    title: {
      en: 'Pain & discomfort follow-up',
      ta: 'வலி மற்றும் அசௌகரிய பரிசோதனை',
      hi: 'दर्द और परेशानी का फॉलो-अप',
    },
    question: {
      en: 'How is your pain or discomfort level compared to earlier?',
      ta: 'முன்பை விட இப்போது உங்கள் வலி அல்லது அசௌகரியம் எப்படி உள்ளது?',
      hi: 'पहले की तुलना में आपका दर्द या परेशानी कैसी है?',
    },
    options: {
      better: {
        en: 'Pain has notably subsided',
        ta: 'வலி கணிசமாகக் குறைந்துள்ளது',
        hi: 'दर्द काफी कम हो गया है',
      },
      same: {
        en: 'Pain remains at about the same level',
        ta: 'வலி அதே அளவில் நீடிக்கிறது',
        hi: 'दर्द लगभग उसी स्तर पर बना हुआ है',
      },
      worse: {
        en: 'Pain has intensified or spreading',
        ta: 'வலி அதிகமாகியுள்ளது அல்லது பரவுகிறது',
        hi: 'दर्द बढ़ गया है या फैल रहा है',
      },
    },
  },
};

/**
 * Resolves template for a question key, falling back safely to general_recovery
 */
export function getCheckInTemplate(key?: string | null): QuestionTemplate {
  if (key && CHECK_IN_TEMPLATES[key]) {
    return CHECK_IN_TEMPLATES[key];
  }
  return CHECK_IN_TEMPLATES.general_recovery;
}

/**
 * Returns localized question text based on active locale ('en', 'ta', 'hi')
 */
export function getCheckInQuestion(key?: string | null, lang: string = 'en'): string {
  const tpl = getCheckInTemplate(key);
  const normalizedLang = lang.toLowerCase().startsWith('ta')
    ? 'ta'
    : lang.toLowerCase().startsWith('hi')
    ? 'hi'
    : 'en';
  return tpl.question[normalizedLang];
}

/**
 * Chooses the best template key based on symptoms or consultation title
 */
export function inferTemplateKey(symptomText?: string | null): string {
  if (!symptomText) return 'general_recovery';
  const text = symptomText.toLowerCase();
  if (text.includes('fever') || text.includes('temperature') || text.includes('chills') || text.includes('காய்ச்சல்') || text.includes('बुखार')) {
    return 'fever_check';
  }
  if (text.includes('cough') || text.includes('throat') || text.includes('breath') || text.includes('இருமல்') || text.includes('खांसी')) {
    return 'respiratory_check';
  }
  if (text.includes('pain') || text.includes('ache') || text.includes('headache') || text.includes('வலி') || text.includes('दर्द')) {
    return 'pain_check';
  }
  return 'general_recovery';
}
