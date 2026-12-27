import { useEffect, useState } from "react";
import { api } from "../api/client";

type Language = "en" | "hi";

const copy = {
  en: {
    eyebrow: "IN-PERSON INTRODUCTIONS",
    title: "Real meetings, arranged with care.",
    steps: ["Both members agree to meet.", "Each pays the coordination fee shown here.", "Our team confirms the plan and arranges a public venue.", "You meet in person, at a pace that feels right."],
    fee: "Current coordination fee",
    feeError: "The current meeting fee could not be loaded. Please ask our team to confirm it before paying.",
    privacyTitle: "Every meeting is kept private.",
    privacy: ["Your phone number and address are never shown to other members.", "Contact details are shared only after both people agree, both pay, and our team confirms.", "Meetings take place only in public venues.", "Member profiles show first names and city only.", "You can hide or delete your account at any time."],
    security: "No online service can promise absolute security, but we follow strict safeguards and review them regularly.",
  },
  hi: {
    eyebrow: "आमने-सामने परिचय",
    title: "सावधानी से तय की गई वास्तविक मुलाकातें।",
    steps: ["दोनों सदस्य मिलने के लिए सहमत होते हैं।", "दोनों यहाँ दिखाई गई समन्वय शुल्क राशि का भुगतान करते हैं।", "हमारी टीम योजना की पुष्टि करके सार्वजनिक स्थान तय करती है।", "आप अपनी सहज गति से आमने-सामने मिलते हैं।"],
    fee: "वर्तमान मुलाकात समन्वय शुल्क",
    feeError: "वर्तमान शुल्क लोड नहीं हो सका। भुगतान से पहले हमारी टीम से इसकी पुष्टि करें।",
    privacyTitle: "हर मुलाकात निजी रखी जाती है।",
    privacy: ["आपका फ़ोन नंबर और पता दूसरे सदस्यों को कभी नहीं दिखाया जाता।", "संपर्क विवरण तभी साझा होते हैं जब दोनों सहमत हों, दोनों भुगतान करें और हमारी टीम पुष्टि करे।", "मुलाकातें केवल सार्वजनिक स्थानों पर होती हैं।", "सदस्य प्रोफ़ाइल में केवल पहला नाम और शहर दिखता है।", "आप अपना खाता कभी भी छिपा या हटा सकते हैं।"],
    security: "कोई ऑनलाइन सेवा पूर्ण सुरक्षा का वादा नहीं कर सकती, लेकिन हम कड़े सुरक्षा उपाय अपनाते हैं और उनकी नियमित समीक्षा करते हैं।",
  },
} as const;

export function RealMeetings({ lang }: { lang: Language }) {
  const [fee, setFee] = useState<number | null>(null);
  const [feeUnavailable, setFeeUnavailable] = useState(false);
  const text = copy[lang];

  useEffect(() => {
    let active = true;
    void api<{ data: { meetingFee: number } }>("/public/settings")
      .then(({ data }) => { if (active) setFee(data.meetingFee); })
      .catch(() => { if (active) setFeeUnavailable(true); });
    return () => { active = false; };
  }, []);

  return <section className="meetings-section" aria-labelledby="real-meetings-title">
    <div className="meetings-intro">
      <p className="eyebrow">{text.eyebrow}</p>
      <h2 id="real-meetings-title">{text.title}</h2>
      <ol>{text.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      {fee !== null ? <p className="meeting-fee">{text.fee}: <strong>₹{fee.toLocaleString("en-IN")}</strong></p> : feeUnavailable && <p className="meeting-fee" role="alert">{text.feeError}</p>}
    </div>
    <aside className="meeting-privacy">
      <h3>{text.privacyTitle}</h3>
      <ul>{text.privacy.map((item) => <li key={item}>{item}</li>)}</ul>
      <p className="meeting-security">{text.security}</p>
    </aside>
  </section>;
}
