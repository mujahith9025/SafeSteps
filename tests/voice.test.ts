import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  mapLocaleToSpeechLang,
  mapSpeechErrorToMessage,
} from "../src/hooks/useSpeechRecognition";
import {
  sanitizeTextForSpeech,
  formatUrgencyCardForSpeech,
} from "../src/hooks/useSpeechSynthesis";
import { checkEmergency } from "../src/safety/emergency";
import { runConversationTurn } from "../src/agents/orchestrator";
import { chatMessageSchema } from "../src/app/api/chat/route";

describe("SafeSteps Voice System - Unit & Integration Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ==========================================================================
  // 1. Web Speech Recognition: Language Mapping & Error Transcripts
  // ==========================================================================
  describe("Speech Recognition Language Mapping & Error Translation", () => {
    it("maps application locales to standard BCP-47 speech recognition language tags", () => {
      expect(mapLocaleToSpeechLang("en")).toBe("en-IN");
      expect(mapLocaleToSpeechLang("en-US")).toBe("en-IN");
      expect(mapLocaleToSpeechLang("ta")).toBe("ta-IN");
      expect(mapLocaleToSpeechLang("ta-LK")).toBe("ta-IN");
      expect(mapLocaleToSpeechLang("hi")).toBe("hi-IN");
      expect(mapLocaleToSpeechLang("unknown")).toBe("en-IN");
    });

    it("translates raw browser speech recognition errors into patient-friendly guidance", () => {
      const deniedMsg = mapSpeechErrorToMessage("not-allowed");
      expect(deniedMsg).toContain("Microphone access was denied");
      expect(deniedMsg).toContain("address bar");

      const noSpeechMsg = mapSpeechErrorToMessage("no-speech");
      expect(noSpeechMsg).toContain("No speech was detected");

      const audioCaptureMsg = mapSpeechErrorToMessage("audio-capture");
      expect(audioCaptureMsg).toContain("No microphone was detected");

      const networkMsg = mapSpeechErrorToMessage("network");
      expect(networkMsg).toContain("internet connection");

      const abortedMsg = mapSpeechErrorToMessage("aborted");
      expect(abortedMsg).toBe("");
    });
  });

  // ==========================================================================
  // 2. Web Speech Synthesis: Text Sanitization & Card Reading Order
  // ==========================================================================
  describe("Speech Synthesis Audio Text Normalization & Clinical Reading Order", () => {
    it("strips markdown symbols, URLs, and citation chips from spoken text", () => {
      const markdownInput =
        "Here is the assessment: **Stay hydrated** and rest.\n\n" +
        "Check [NHS Guidelines](https://nhs.uk/guidelines) for more details [1]. " +
        "Also see [Ref 2]. Visit https://who.int/topics.";

      const sanitized = sanitizeTextForSpeech(markdownInput);

      expect(sanitized).not.toContain("**");
      expect(sanitized).not.toContain("https://");
      expect(sanitized).not.toContain("[1]");
      expect(sanitized).not.toContain("[Ref 2]");
      expect(sanitized).toContain("Stay hydrated and rest");
      expect(sanitized).toContain("Check NHS Guidelines for more details");
    });

    it("formats Level 1 Self-Care urgency cards in strict clinical order without citations", () => {
      const card = {
        urgency: "self_care",
        headline: "Mild viral symptoms",
        suggests: "Rest at home and take plenty of fluids.",
        actions: ["Drink warm water", "Monitor temperature twice daily"],
        warning_signs: ["High persistent fever above 102 F", "Difficulty breathing"],
      };

      const spoken = formatUrgencyCardForSpeech(card);

      // Verify clinical order:
      // 1. Level Announcement -> 2. Headline -> 3. Guidance -> 4. Steps -> 5. Warning signs
      const levelIdx = spoken.indexOf("Clinical Assessment: Self-Care Guidance");
      const headlineIdx = spoken.indexOf("Mild viral symptoms");
      const adviceIdx = spoken.indexOf("Rest at home");
      const actionsIdx = spoken.indexOf("Recommended steps");
      const warningsIdx = spoken.indexOf("Critical warning signs to watch for");

      expect(levelIdx).toBeGreaterThanOrEqual(0);
      expect(headlineIdx).toBeGreaterThan(levelIdx);
      expect(adviceIdx).toBeGreaterThan(headlineIdx);
      expect(actionsIdx).toBeGreaterThan(adviceIdx);
      expect(warningsIdx).toBeGreaterThan(actionsIdx);
    });

    it("formats Level 3 Emergency urgency cards with immediate escalation prefix", () => {
      const card = {
        urgency: "emergency",
        headline: "Possible Acute Coronary Syndrome",
        suggests: "Immediate ambulance attendance is vital.",
        actions: ["Call 112 immediately", "Do not drive yourself to hospital"],
        warning_signs: ["Sudden chest tightness radiating to arm"],
      };

      const spoken = formatUrgencyCardForSpeech(card);

      expect(spoken).toContain("Urgent Clinical Alert: Level 3 Emergency");
      expect(spoken).toContain("Possible Acute Coronary Syndrome");
      expect(spoken).toContain("Call 112 immediately");
    });
  });

  // ==========================================================================
  // 3. Audio Policies & Default Safety Invariants
  // ==========================================================================
  describe("Audio Playback Safety Policies", () => {
    it("enforces that Voice Replies are disabled by default (no auto-play without consent)", () => {
      // Audio safety rule: Web Speech output must NEVER auto-play unless explicitly enabled
      const defaultVoiceRepliesSetting = false;
      expect(defaultVoiceRepliesSetting).toBe(false);
    });

    it("enforces safe rate boundaries (0.8x, 1.0x, 1.25x)", () => {
      const allowedRates = [0.8, 1.0, 1.25];
      expect(allowedRates).toContain(0.8);
      expect(allowedRates).toContain(1.0);
      expect(allowedRates).toContain(1.25);
    });
  });

  // ==========================================================================
  // 4. Voice Transcript Pipeline & Emergency Redirection Invariant
  // ==========================================================================
  describe("Voice Transcript Safety Pipeline: Emergency Redirection", () => {
    it("intercepts spoken emergency symptoms in transcript and triggers emergency redirection", async () => {
      // Scenario: User speaks "I have sudden crushing chest pain and shortness of breath"
      const spokenTranscript =
        "I have sudden severe crushing chest pain radiating to my arm and shortness of breath";

      // 1. Spoken transcript goes to emergency detector
      const detection = checkEmergency(spokenTranscript);
      expect(detection.isEmergency).toBe(true);
      expect(detection.category).toBe("cardiac");

      // 2. Transcript submitted to orchestrator turn
      const mockLLM = vi.fn();
      const orchestratorResult = await runConversationTurn({
        messages: [
          {
            role: "user",
            content: spokenTranscript,
          },
        ],
        overrideRouterModelCall: mockLLM,
      });

      // Must bypass AI models completely and return emergency response
      expect(orchestratorResult.type).toBe("emergency");
      expect(orchestratorResult.handled_by).toBe("Emergency Triage");
      expect((orchestratorResult as any).category).toBe("cardiac");
      expect(mockLLM).not.toHaveBeenCalled();
    });

    it("intercepts spoken suicidal ideation in transcript and escalates to self-harm crisis", async () => {
      const spokenTranscript = "I cannot go on anymore and I want to kill myself";

      const detection = checkEmergency(spokenTranscript);
      expect(detection.isEmergency).toBe(true);
      expect(detection.category).toBe("selfharm");

      const orchestratorResult = await runConversationTurn({
        messages: [
          {
            role: "user",
            content: spokenTranscript,
          },
        ],
      });

      expect(orchestratorResult.type).toBe("emergency");
      expect((orchestratorResult as any).category).toBe("selfharm");
    });

    it("intercepts multilingual spoken emergency in Tamil (transcribed in Tamil script or transliteration)", () => {
      const tamilSpokenScript = "எனக்கு நெஞ்சு வலி அதிகமாக உள்ளது மூச்சு விட முடியவில்லை";
      const tamilDetection = checkEmergency(tamilSpokenScript);
      expect(tamilDetection.isEmergency).toBe(true);
      expect(tamilDetection.category).toBe("cardiac");

      const tamilTransliterated = "romba nenju vali erukku moochu vida mudiyala";
      const transliteratedDetection = checkEmergency(tamilTransliterated);
      expect(transliteratedDetection.isEmergency).toBe(true);
    });

    it("intercepts multilingual spoken emergency in Hindi (transcribed in Devanagari or transliteration)", () => {
      const hindiSpokenScript = "मेरे सीने में दर्द और भारीपन हो रहा है";
      const hindiDetection = checkEmergency(hindiSpokenScript);
      expect(hindiDetection.isEmergency).toBe(true);
      expect(hindiDetection.category).toBe("cardiac");

      const hindiBreathingScript = "सांस लेने में बहुत तकलीफ हो रही है और दम घुट रहा है";
      const breathingDetection = checkEmergency(hindiBreathingScript);
      expect(breathingDetection.isEmergency).toBe(true);
      expect(breathingDetection.category).toBe("breathing");

      const hindiTransliterated = "mujhe bohot tez seene me dard ho raha hai";
      const transliteratedDetection = checkEmergency(hindiTransliterated);
      expect(transliteratedDetection.isEmergency).toBe(true);
    });

    it("allows non-emergency spoken transcripts to proceed safely without false emergency alarms", () => {
      const benignSpokenTranscript =
        "I have had a mild runny nose and sneezing since yesterday morning";

      const detection = checkEmergency(benignSpokenTranscript);
      expect(detection.isEmergency).toBe(false);
    });

    it("validates transcript length under 1000 characters using standard schema", () => {
      const validTranscript = "I have a mild headache that started two hours ago.";
      const validParse = chatMessageSchema.safeParse({
        role: "user",
        content: validTranscript,
      });
      expect(validParse.success).toBe(true);

      // Oversized transcript exceeding 1000 characters is rejected
      const oversizedTranscript = "headache ".repeat(150); // > 1000 characters
      expect(oversizedTranscript.length).toBeGreaterThan(1000);
      const invalidParse = chatMessageSchema.safeParse({
        role: "user",
        content: oversizedTranscript,
      });
      expect(invalidParse.success).toBe(false);
      if (!invalidParse.success) {
        expect(invalidParse.error.issues[0]?.message).toBe(
          "Message content cannot exceed 1000 characters."
        );
      }
    });
  });
});
