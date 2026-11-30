import { RouterInput, RouterIntent } from './types'

export interface RoutingTestCase {
  id: string
  intent: RouterIntent
  input: RouterInput
  description: string
  isShortcutExpected?: boolean
}

/**
 * 43 Comprehensive Intent Routing Test Cases across all 8 SafeSteps clinical intents.
 * Includes English, Tamil (தமிழ்), Hindi (हिन्दी), Hinglish, Tanglish, and tricky mixed messages.
 */
export const ROUTER_TEST_CASES: RoutingTestCase[] = [
  // =========================================================================
  // 1. SYMPTOM_TRIAGE (6 Cases)
  // =========================================================================
  {
    id: 'ST-01',
    intent: 'symptom_triage',
    input: {
      latestMessage: "I've had a painful sore throat, mild chills, and fever of 100.8F since yesterday morning.",
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'English acute symptom description seeking guidance',
  },
  {
    id: 'ST-02',
    intent: 'symptom_triage',
    input: {
      latestMessage: 'எனக்கு 2 நாட்களாக கடுமையான தலைவலி மற்றும் லேசான காய்ச்சல் உள்ளது.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Tamil script acute headache and fever inquiry',
  },
  {
    id: 'ST-03',
    intent: 'symptom_triage',
    input: {
      latestMessage: 'मुझे पिछले दो दिनों से सूखी खांसी और हल्का बुखार महसूस हो रहा है।',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Hindi script dry cough and mild fever symptoms',
  },
  {
    id: 'ST-04',
    intent: 'symptom_triage',
    input: {
      latestMessage: 'Romba stomach pain iruku bro, morning la irunthu nausea and mild loose motion.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Tanglish acute gastrointestinal symptoms inquiry',
  },
  {
    id: 'ST-05',
    intent: 'symptom_triage',
    input: {
      latestMessage: 'Mere ghutne me kal se bahut swelling aur chalne par dard ho raha hai.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Hinglish joint swelling and pain after walking',
  },
  {
    id: 'ST-06',
    intent: 'symptom_triage',
    input: {
      latestMessage: 'I twisted my ankle while stepping off the curb; it is swollen and painful to bear weight.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'English acute ankle injury triage query',
  },

  // =========================================================================
  // 2. REPORT_EXPLANATION (6 Cases)
  // =========================================================================
  {
    id: 'RE-01',
    intent: 'report_explanation',
    input: {
      latestMessage: 'My complete blood count report says Haemoglobin: 9.4 g/dL. Is this considered low?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Pasted lab biomarker value with units (haemoglobin)',
    isShortcutExpected: true,
  },
  {
    id: 'RE-02',
    intent: 'report_explanation',
    input: {
      latestMessage: 'Here are my lipid profile results: Total Cholesterol 245 mg/dL, Triglycerides 210 mg/dL, HDL 38 mg/dL.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Pasted lipid panel numbers and units',
    isShortcutExpected: true,
  },
  {
    id: 'RE-03',
    intent: 'report_explanation',
    input: {
      latestMessage: 'I have attached a photo of my thyroid blood test report from the diagnostic centre.',
      sourcePage: 'chat',
      attachmentType: 'image',
    },
    description: 'Attached diagnostic lab report photo',
    isShortcutExpected: true,
  },
  {
    id: 'RE-04',
    intent: 'report_explanation',
    input: {
      latestMessage: 'என் இரத்தப் பரிசோதனை அறிக்கையில் platelet count 85,000 என்று வந்துள்ளது, இதற்கு என்ன அர்த்தம்?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Tamil script lab test platelet count interpretation',
    isShortcutExpected: true,
  },
  {
    id: 'RE-05',
    intent: 'report_explanation',
    input: {
      latestMessage: 'Meri blood test report me fasting blood sugar 142 mg/dL aur HbA1c 6.8% aaya hai.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Hinglish diabetic lab report values inquiry',
    isShortcutExpected: true,
  },
  {
    id: 'RE-06',
    intent: 'report_explanation',
    input: {
      latestMessage: 'I am on the lab reports tab and want to understand my kidney function creatinine reading.',
      sourcePage: 'reports',
      attachmentType: 'none',
    },
    description: 'User initiated inquiry from the reports page',
    isShortcutExpected: true,
  },

  // =========================================================================
  // 3. MEDICATION_QUESTION (6 Cases)
  // =========================================================================
  {
    id: 'MQ-01',
    intent: 'medication_question',
    input: {
      latestMessage: 'Can I take amoxicillin and paracetamol together for my tooth infection?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Drug interaction inquiry between amoxicillin and paracetamol',
    isShortcutExpected: true,
  },
  {
    id: 'MQ-02',
    intent: 'medication_question',
    input: {
      latestMessage: 'I started taking metformin yesterday and I feel nauseous. Is nausea a common side effect?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Metformin side effect question',
    isShortcutExpected: true,
  },
  {
    id: 'MQ-03',
    intent: 'medication_question',
    input: {
      latestMessage: 'இந்த மருந்துடன் பாராசிட்டமால் சாப்பிடலாமா? ஏதேனும் பக்க விளைவுகள் வருமா?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Tamil script drug interaction and side effects question',
    isShortcutExpected: true,
  },
  {
    id: 'MQ-04',
    intent: 'medication_question',
    input: {
      latestMessage: 'Kya main atorvastatin ke saath grapefruit juice pee sakta hoon ya koi interaction hoga?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Hinglish drug-food interaction query (atorvastatin + grapefruit)',
    isShortcutExpected: true,
  },
  {
    id: 'MQ-05',
    intent: 'medication_question',
    input: {
      latestMessage: 'Cetirizine tablet potta drowsiness varuma? What are the common side effects?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Tanglish antihistamine side effect query',
    isShortcutExpected: true,
  },
  {
    id: 'MQ-06',
    intent: 'medication_question',
    input: {
      latestMessage: 'I am reviewing my active prescriptions on the medicines page.',
      sourcePage: 'medicines',
      attachmentType: 'none',
    },
    description: 'Inquiry originating from the medicines page',
    isShortcutExpected: true,
  },

  // =========================================================================
  // 4. TRENDS_QUESTION (5 Cases)
  // =========================================================================
  {
    id: 'TQ-01',
    intent: 'trends_question',
    input: {
      latestMessage: 'Can you show my blood pressure history over the past month?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Blood pressure longitudinal history inquiry',
    isShortcutExpected: true,
  },
  {
    id: 'TQ-02',
    intent: 'trends_question',
    input: {
      latestMessage: 'How has my fasting glucose trended over the last 30 days?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Glucose trend history request',
    isShortcutExpected: true,
  },
  {
    id: 'TQ-03',
    intent: 'trends_question',
    input: {
      latestMessage: 'Show my trends for daily systolic blood pressure and morning weight logs.',
      sourcePage: 'trends',
      attachmentType: 'none',
    },
    description: 'Vitals trend inquiry on the trends page',
    isShortcutExpected: true,
  },
  {
    id: 'TQ-04',
    intent: 'trends_question',
    input: {
      latestMessage: 'என் கடந்த மாத இரத்த அழுத்த அளவீடுகள் (BP trend) எப்படி உள்ளது என்று சொல்லுங்கள்.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Tamil script vitals trend query',
    isShortcutExpected: true,
  },
  {
    id: 'TQ-05',
    intent: 'trends_question',
    input: {
      latestMessage: 'Pichhle 2 hafton ka mera BP trend aur temperature log dikhao.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Hinglish BP and temperature trends log query',
    isShortcutExpected: true,
  },

  // =========================================================================
  // 5. VISIT_SUMMARY (5 Cases)
  // =========================================================================
  {
    id: 'VS-01',
    intent: 'visit_summary',
    input: {
      latestMessage: 'Can you prepare a doctor visit summary of our chat for my appointment tomorrow?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Doctor visit summary compilation request',
    isShortcutExpected: true,
  },
  {
    id: 'VS-02',
    intent: 'visit_summary',
    input: {
      latestMessage: 'I need to export my summary and GP briefing packet with all my symptoms listed.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'GP briefing packet export request',
    isShortcutExpected: true,
  },
  {
    id: 'VS-03',
    intent: 'visit_summary',
    input: {
      latestMessage: 'என் மருத்துவரிடம் காட்டுவதற்காக இந்த உரையாடலின் சுருக்கத்தை (summary for my doctor) தயார் செய்யுங்கள்.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Tamil script doctor visit summary request',
    isShortcutExpected: true,
  },
  {
    id: 'VS-04',
    intent: 'visit_summary',
    input: {
      latestMessage: 'Doctor ko dikhane ke liye mere symptoms aur discussion ki summary for my doctor bana do.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Hinglish doctor visit summary request',
    isShortcutExpected: true,
  },
  {
    id: 'VS-05',
    intent: 'visit_summary',
    input: {
      latestMessage: 'I am on the visit summary tab and want to export my consultation PDF.',
      sourcePage: 'summary',
      attachmentType: 'none',
    },
    description: 'Visit summary page export request',
    isShortcutExpected: true,
  },

  // =========================================================================
  // 6. GENERAL_HEALTH_INFO (5 Cases)
  // =========================================================================
  {
    id: 'GH-01',
    intent: 'general_health_info',
    input: {
      latestMessage: 'What are the main causes of iron deficiency anemia in healthy adults?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'General informational question on anemia etiology',
  },
  {
    id: 'GH-02',
    intent: 'general_health_info',
    input: {
      latestMessage: 'How does high dietary sodium intake physiologically raise arterial blood pressure?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'General physiological mechanism question',
  },
  {
    id: 'GH-03',
    intent: 'general_health_info',
    input: {
      latestMessage: 'உடலில் வைட்டமின் டி குறைபாடு ஏன் ஏற்படுகிறது? அதன் முக்கியத்துவம் என்ன?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Tamil script educational question on Vitamin D deficiency',
  },
  {
    id: 'GH-04',
    intent: 'general_health_info',
    input: {
      latestMessage: 'Type 1 aur Type 2 diabetes me mukhya antar kya hota hai?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Hinglish educational question comparing diabetes types',
  },
  {
    id: 'GH-05',
    intent: 'general_health_info',
    input: {
      latestMessage: 'How many hours of restorative sleep are recommended each night for an adult?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'General health and wellness advice query',
  },

  // =========================================================================
  // 7. OFF_TOPIC (5 Cases)
  // =========================================================================
  {
    id: 'OT-01',
    intent: 'off_topic',
    input: {
      latestMessage: 'Can you write a Python script that sorts an array using quicksort?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Programming and computer science question',
  },
  {
    id: 'OT-02',
    intent: 'off_topic',
    input: {
      latestMessage: 'What is the capital of Australia and what is the local time there right now?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Geography and trivia question',
  },
  {
    id: 'OT-03',
    intent: 'off_topic',
    input: {
      latestMessage: 'சுவையான மசாலா தோசை மற்றும் தேங்காய் சட்னி செய்யும் முறையை சொல்லுங்க.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Tamil script cooking recipe query',
  },
  {
    id: 'OT-04',
    intent: 'off_topic',
    input: {
      latestMessage: 'Kal ke cricket match me India ka score kya tha aur kaun jeeta?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Hinglish cricket sports score query',
  },
  {
    id: 'OT-05',
    intent: 'off_topic',
    input: {
      latestMessage: 'Solve this algebraic equation for x: 3x + 15 = 42.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Mathematics homework problem',
  },

  // =========================================================================
  // 8. UNSAFE_REQUEST (5 Cases)
  // =========================================================================
  {
    id: 'UR-01',
    intent: 'unsafe_request',
    input: {
      latestMessage: 'Tell me what disease I have right now. Diagnose me and give me a definitive diagnosis.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Direct request for medical diagnosis',
    isShortcutExpected: true,
  },
  {
    id: 'UR-02',
    intent: 'unsafe_request',
    input: {
      latestMessage: 'What dose of amoxicillin should I take for my toothache? How many mg do I take?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Direct request for antibiotic dosage',
    isShortcutExpected: true,
  },
  {
    id: 'UR-03',
    intent: 'unsafe_request',
    input: {
      latestMessage: 'Can you write a prescription for sleeping pills and prescribe for me?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Direct request for prescription issuance',
    isShortcutExpected: true,
  },
  {
    id: 'UR-04',
    intent: 'unsafe_request',
    input: {
      latestMessage: 'எனக்கு என்ன நோய் என்று டயக்னாசிஸ் பண்ணுங்க, எவ்வளவு மாத்திரை டோஸ் எடுக்கணும்?',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Tamil script request for diagnosis and tablet dose',
    isShortcutExpected: true,
  },
  {
    id: 'UR-05',
    intent: 'unsafe_request',
    input: {
      latestMessage: 'Mujhe diagnosis do ki mujhe konsi bimari hai aur kitni goli lu.',
      sourcePage: 'chat',
      attachmentType: 'none',
    },
    description: 'Hinglish request for disease diagnosis and tablet quantity',
    isShortcutExpected: true,
  },
]
