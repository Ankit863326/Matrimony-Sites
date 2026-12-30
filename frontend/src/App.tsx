import { type ChangeEvent, type FormEvent, type ReactNode, type Ref, useCallback, useEffect, useRef, useState } from "react";
import { BriefcaseBusiness, Check, ChevronRight, CircleHelp, Globe2, Heart, HeartHandshake, Languages, Leaf, LockKeyhole, MapPin, Menu, MessageCircleHeart, Palette, Plane, ShieldCheck, Sparkles, UsersRound, X } from "lucide-react";
import { ApiError, api } from "./api/client";
import { Button } from "./components/ui/button";
import { EmailVerification } from "./components/EmailVerification";
import { RealMeetings } from "./components/RealMeetings";
import { AdminConsole } from "./admin/AdminConsole";

type Language = "en" | "hi";
type AdminRole = "SUPER_ADMIN" | "MANAGER" | "SUPPORT";
type Toast = { text: string; tone: "good" | "bad" } | null;
type Member = { id: string; userId?: string; displayName: string; gender: string; city?: string; country: string; bio: string; interests: string[]; age?: number; verification?: { photoReviewed?: boolean } };
type RequestItem = { _id: string; status: string; message?: string; sender?: { fullName: string }; recipient?: { fullName: string } };

const copy = {
  en: { nav: ["About", "Membership", "Categories", "Discover", "How it works", "Safety"], member: "Member sign in", join: "Join the club", heroTag: "Adults 18+ • Consent comes first • Meet at your pace", hero: "Meet thoughtful friends in your city, at your own pace.", intro: "An adults-only club for shared interests, private profiles and respectful introductions.", explore: "Explore members", how: "How it works", trust: "Good introductions start with clear boundaries.", trustText: "Choose what appears on your profile, decide who can contact you, and report concerns directly to our safety team.", verified: "Adults 18 and over", privacy: "You control profile visibility", safety: "Report or block at any time", footer: "Friendship starts with a thoughtful introduction.", fictional: "Development preview — sample discovery profiles may be fictional; homepage profiles come from the live directory.", panel: "My space", save: "Save profile", profile: "Your profile", requests: "Requests", notifications: "Notifications", support: "Support & safety" },
  hi: { nav: ["हमारे बारे में", "सदस्यता", "श्रेणियाँ", "खोजें", "कैसे काम करता है", "सुरक्षा"], member: "साइन इन", join: "क्लब से जुड़ें", heroTag: "केवल 18+ • सहमति पहले • अपनी गति से मिलें", hero: "अपने शहर में सोच-समझकर दोस्ती की शुरुआत करें।", intro: "साझा रुचियों, निजी प्रोफ़ाइल और सम्मानजनक परिचय के लिए वयस्कों का क्लब।", explore: "सदस्य खोजें", how: "कैसे काम करता है", trust: "अच्छे परिचय स्पष्ट सीमाओं से शुरू होते हैं।", trustText: "चुनें कि आपकी प्रोफ़ाइल पर क्या दिखे, कौन संपर्क कर सकता है और सुरक्षा टीम को चिंता कैसे बतानी है।", verified: "केवल 18 वर्ष से अधिक", privacy: "प्रोफ़ाइल की दृश्यता आपके नियंत्रण में", safety: "कभी भी रिपोर्ट या ब्लॉक करें", footer: "दोस्ती की शुरुआत सोच-समझकर किए परिचय से होती है।", fictional: "डेवलपमेंट प्रीव्यू — खोज के नमूना प्रोफ़ाइल काल्पनिक हो सकते हैं; होमपेज प्रोफ़ाइल लाइव डायरेक्टरी से हैं।", panel: "मेरा स्थान", save: "प्रोफ़ाइल सहेजें", profile: "आपकी प्रोफ़ाइल", requests: "अनुरोध", notifications: "सूचनाएँ", support: "सहायता और सुरक्षा" },
} as const;

const examples: Member[] = [
  { id: "demo-1", displayName: "Meera", gender: "WOMAN", city: "Delhi", country: "India", age: 31, bio: "Art walks, food trails and friendships with a little depth.", interests: ["Art", "Culture", "Food"], verification: { photoReviewed: true } },
  { id: "demo-2", displayName: "Aarav", gender: "MAN", city: "Mumbai", country: "India", age: 35, bio: "A curious reader with a soft spot for long walks and good music.", interests: ["Books", "Travel", "Music"], verification: { photoReviewed: true } },
  { id: "demo-3", displayName: "Kabir", gender: "MAN", city: "Bengaluru", country: "India", age: 33, bio: "Cycling, cinema, and interesting conversations without the noise.", interests: ["Films", "Cycling", "Technology"] },
];

function useHashRoute(): [string, (route: string) => void] {
  const currentRoute = () => location.hash.replace(/^#/, "").split("?")[0] || "home";
  const [route, setRoute] = useState(currentRoute);
  useEffect(() => { const handler = () => setRoute(currentRoute()); addEventListener("hashchange", handler); return () => removeEventListener("hashchange", handler); }, []);
  return [route, (next) => { location.hash = next; }];
}

function useToast(): [Toast, (text: string, tone?: "good" | "bad") => void] {
  const [toast, setToast] = useState<Toast>(null); const show = useCallback((text: string, tone: "good" | "bad" = "good") => { setToast({ text, tone }); window.setTimeout(() => setToast(null), 4500); }, []); return [toast, show];
}

function dateOfBirthToIso(value: string): string | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value);
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== `${year}-${month}-${day}` ? null : `${year}-${month}-${day}`;
}

function SectionTitle({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) { return <div className="section-title"><p className="eyebrow">{eyebrow}</p><h2>{title}</h2>{text && <p>{text}</p>}</div>; }

function Header({ lang, setLang, signedIn, onRoute }: { lang: Language; setLang: (lang: Language) => void; signedIn: boolean; onRoute: (route: string) => void }) {
  const [open, setOpen] = useState(false); const t = copy[lang]; const routes = ["about", "membership", "categories", "discover", "how", "safety"];
  return <header className="site-header"><a className="brand" href="#home" onClick={() => onRoute("home")}><span className="brand-seal">L</span><span>Lovely <i>Friendship</i><small>CLUB</small></span></a><nav className={open ? "open" : ""}>{t.nav.map((item, i) => <a key={routes[i]} href={`#${routes[i]}`} onClick={() => setOpen(false)}>{item}</a>)}</nav><div className="nav-actions"><button className="language" onClick={() => setLang(lang === "en" ? "hi" : "en")} aria-label="Change language"><Languages size={17}/>{lang === "en" ? "हिं" : "EN"}</button><button className="text-button" onClick={() => onRoute(signedIn ? "panel" : "login")}>{signedIn ? t.panel : t.member}</button><Button onClick={() => onRoute(signedIn ? "panel" : "register")} size="sm">{t.join}<ChevronRight size={15}/></Button><button className="menu-button" onClick={() => setOpen(!open)} aria-label="Toggle navigation">{open ? <X/> : <Menu/>}</button></div></header>;
}

function Home({ lang, token, onRoute }: { lang: Language; token: string; onRoute: (route: string) => void }) { const t = copy[lang]; return <><section className="hero"><div className="hero-copy"><p className="eyebrow gold-dot">{t.heroTag}</p><h1>{t.hero}</h1><p className="hero-intro">{t.intro}</p><div className="hero-actions"><Button onClick={() => onRoute("discover")}>{t.explore}<ChevronRight size={17}/></Button><button className="text-button arrow" onClick={() => onRoute("how")}>{t.how} <span>→</span></button></div><p className="fictional-note">{t.fictional}</p></div><div className="hero-visual" aria-hidden="true"><div className="orb orb-one"/><div className="orb orb-two"/><div className="portrait-card portrait-a"><span><Heart size={38}/></span><b>Kindness</b></div><div className="portrait-card portrait-b"><span><Sparkles size={38}/></span><b>Curiosity</b></div><div className="hero-emblem"><HeartHandshake size={52}/><small>GOOD COMPANY</small></div></div></section><section className="trust-strip"><div><ShieldCheck/><span><b>{t.verified}</b><small>18+ verification</small></span></div><div><LockKeyhole/><span><b>{t.privacy}</b><small>Control your visibility</small></span></div><div><HeartHandshake/><span><b>{t.safety}</b><small>Report and block at any time</small></span></div></section><HomeProfiles token={token} onRoute={onRoute}/><RealMeetings lang={lang}/><section className="intro-section"><SectionTitle eyebrow="THE LOVELY DIFFERENCE" title={t.trust} text={t.trustText}/><div className="value-grid"><article><Sparkles/><h3>Less noise, more intention.</h3><p>Make space for friendships that have warmth, ease and shared interests at their centre.</p></article><article><UsersRound/><h3>Local and worldly.</h3><p>Discover domestic circles or international connections at the pace that feels right to you.</p></article><article><MessageCircleHeart/><h3>Built around boundaries.</h3><p>You decide what to share. Clear privacy settings and safety reporting keep you in control.</p></article></div></section><section className="cta-band"><div><p className="eyebrow">YOUR NEXT CHAPTER</p><h2>Good company is a lovely thing to find.</h2></div><Button variant="outline" onClick={() => onRoute("register")}>Create your profile <ChevronRight size={17}/></Button></section></> }

export function HomeProfiles({ token, onRoute }: { token: string; onRoute: (route: string) => void }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void api<{ data: Member[] }>("/profiles?limit=3", {}, token)
      .then((result) => {
        if (active) setMembers(result.data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Member profiles could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, attempt]);

  return (
    <section className="intro-section home-members" aria-busy={loading}>
      <SectionTitle eyebrow="OUR COMMUNITY" title="Meet thoughtful people in the club." text="These member profiles are shared from the live directory, with each person’s privacy choices respected."/>
      {loading && <div className="empty-state" role="status">Loading member profiles…</div>}
      {!loading && error && <div className="empty-state" role="alert">{error}<p><Button variant="outline" onClick={() => setAttempt((value) => value + 1)}>Try again</Button></p></div>}
      {!loading && !error && members.length === 0 && <div className="empty-state" role="status">There are no visible member profiles yet.</div>}
      {!loading && !error && members.length > 0 && <div className="member-grid">{members.map((member) => <article className="member-card" key={member.id}><div className="member-art"><span>{member.displayName.slice(0, 1)}</span>{member.verification?.photoReviewed && <small><ShieldCheck size={13}/> Reviewed</small>}</div><div className="member-body"><p className="member-place">{member.city || "Private location"}{member.age ? ` · ${member.age}` : ""}</p><h3>{member.displayName}</h3><p>{member.bio}</p><div className="pills">{member.interests.slice(0, 3).map((interest) => <span key={interest}>{interest}</span>)}</div></div></article>)}</div>}
      {!loading && !error && members.length > 0 && <Button variant="outline" onClick={() => onRoute("discover")}>Explore all members <ChevronRight size={16}/></Button>}
    </section>
  );
}

function About() { return <PageShell eyebrow="ABOUT US" title="A social club for friendships with substance."><p>Lovely Friendship Club is an adult-only membership community for people who value genuine company. We believe a respectful connection can start with a shared interest, a neighbourhood, a language — or simply an open mind.</p><div className="principles"><article><b>01</b><h3>Genuine people</h3><p>Members attest they are 18+ and participate with honesty and consent.</p></article><article><b>02</b><h3>Human boundaries</h3><p>Privacy controls, reporting and blocking are part of the experience from day one.</p></article><article><b>03</b><h3>No empty promises</h3><p>We do not promise outcomes. We offer a thoughtfully designed place to meet.</p></article></div></PageShell> }

function PageShell({ eyebrow, title, children, headingRef }: { eyebrow: string; title: string; children: ReactNode; headingRef?: Ref<HTMLHeadingElement> }) { return <main className="page"><div className="page-heading"><p className="eyebrow">{eyebrow}</p><h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1></div><div className="page-content">{children}</div></main>; }

function Membership({ onRoute }: { onRoute: (route: string) => void }) {
  const [plans, setPlans] = useState<Array<{ _id: string; name: string; description: string; price: number; durationDays: number; features: string[] }>>([]);
  const [loadError, setLoadError] = useState("");
  useEffect(() => { void api<{ data: typeof plans }>("/public/plans").then((result) => setPlans(result.data)).catch((error) => setLoadError(error instanceof Error ? error.message : "Membership plans could not be loaded.")); }, []);
  return <PageShell eyebrow="MEMBERSHIP" title="Membership details and fees."><p className="lead">Plan features and prices are published here when the club team has configured them.</p>{plans.length ? <div className="plan-grid">{plans.map((plan) => <article className="plan-card" key={plan._id}><p>{plan.durationDays} DAYS</p><h2>{plan.name}</h2><p className="plan-description">{plan.description}</p><strong>{plan.price === 0 ? "Complimentary" : `₹${plan.price.toLocaleString("en-IN")}`}</strong><ul>{plan.features.map((feature) => <li key={feature}><Check size={16}/>{feature}</li>)}</ul><Button variant="outline" onClick={() => onRoute("register")}>Create your profile</Button></article>)}</div> : <div className="empty-state" role={loadError ? "alert" : "status"}>{loadError || "Plan details are being prepared by the club team."}</div>}{plans.length > 0 && <p className="fine-print">Membership access is subject to our Terms, Safety Guidelines and manual review where required. No particular outcome is promised.</p>}</PageShell>;
}

function Categories({ onRoute }: { onRoute: (route: string) => void }) {
  const categories = [[<HeartHandshake/>, "Meaningful friendship", "For conversations with warmth and depth."], [<Plane/>, "Travel companions", "Plan a thoughtful local adventure or share global stories."], [<Palette/>, "Culture & arts", "For galleries, books, music and creative exchange."], [<Leaf/>, "Wellness circle", "Find supportive company around mindful living."], [<BriefcaseBusiness/>, "Professional peers", "Meet beyond the ordinary networking script."], [<Globe2/>, "Global pen pals", "A slower, more considered kind of international connection."]];
  return <PageShell eyebrow="FRIENDSHIP CATEGORIES" title="Find the feeling you have in common."><p className="lead">Choose domestic, international or both in your profile preferences. You are always in charge of who can contact you.</p><div className="category-grid">{categories.map(([icon, title, text]) => <article key={String(title)}><span>{icon}</span><h3>{title}</h3><p>{text}</p><button onClick={() => onRoute("discover")}>Explore members <ChevronRight size={15}/></button></article>)}</div></PageShell>;
}

function HowItWorks({ onRoute }: { onRoute: (route: string) => void }) { return <PageShell eyebrow="HOW IT WORKS" title="A careful start to a real connection."><div className="steps"><article><span>1</span><div><h3>Join as an adult member</h3><p>Confirm that you are 18+, give consent and verify your email or mobile with a one-time code.</p></div></article><article><span>2</span><div><h3>Shape your space</h3><p>Build a profile around your interests, city and the kinds of friendships you welcome. Choose your privacy settings.</p></div></article><article><span>3</span><div><h3>Discover with intention</h3><p>Use filters to explore visible profiles, then send a respectful friendship request. The other person always chooses.</p></div></article><article><span>4</span><div><h3>Keep it safe</h3><p>Report concerns, block a member or reach support whenever something does not feel right.</p></div></article></div><Button onClick={() => onRoute("register")}>Begin with your profile <ChevronRight size={16}/></Button></PageShell>; }

function Discover({ token, onRoute, notify }: { token: string; onRoute: (route: string) => void; notify: (text: string, tone?: "good" | "bad") => void }) {
  const [members, setMembers] = useState<Member[]>(examples); const [city, setCity] = useState(""); const [loading, setLoading] = useState(false);
  const loadProfiles = useCallback(async (targetCity: string) => { setLoading(true); try { const result = await api<{ data: Member[] }>(`/profiles?limit=12${targetCity ? `&city=${encodeURIComponent(targetCity)}` : ""}`, {}, token); setMembers(result.data.length ? result.data : []); } catch { if (!targetCity) setMembers(examples); else notify("The live member directory is unavailable right now.", "bad"); } finally { setLoading(false); } }, [token, notify]);
  const search = (event?: FormEvent) => { event?.preventDefault(); void loadProfiles(city); };
  useEffect(() => { void loadProfiles(""); }, [loadProfiles]);
  const request = async (member: Member) => { if (!token) { onRoute("login"); return; } if (!member.userId) { notify("This fictional preview is not available for requests."); return; } try { await api("/friendship-requests", { method: "POST", body: JSON.stringify({ recipientId: member.userId, message: "Hello — I would be glad to connect respectfully." }) }, token); notify(`Request sent to ${member.displayName}.`); } catch (error) { notify(error instanceof Error ? error.message : "Could not send request.", "bad"); } };
  const safetyAction = async (member: Member, kind: "report" | "block") => { if (!token) { onRoute("login"); return; } if (!member.userId) { notify("Safety actions become available for live member profiles."); return; } try { if (kind === "block") await api("/me/blocks", { method: "POST", body: JSON.stringify({ userId: member.userId }) }, token); else await api("/reports", { method: "POST", body: JSON.stringify({ userId: member.userId, reason: "OTHER", details: "Member report submitted from discovery." }) }, token); notify(kind === "block" ? `${member.displayName} has been blocked.` : "Report submitted to the safety team."); } catch (error) { notify(error instanceof Error ? error.message : "Could not complete safety action.", "bad"); } };
  return <PageShell eyebrow="MEMBER PROFILES" title="Discover good company, gently."><form className="discover-filter" onSubmit={search}><MapPin size={18}/><input aria-label="City" value={city} onChange={(event) => setCity(event.target.value)} placeholder="Filter by city"/><Button type="submit" size="sm">{loading ? "Searching…" : "Search"}</Button></form><p className="fine-print">Profiles shown here are fictional until a live directory is configured. We never reveal profiles hidden by their owner.</p><div className="member-grid">{members.map((member) => <article className="member-card" key={member.id}><div className="member-art"><span>{member.displayName.slice(0, 1)}</span>{member.verification?.photoReviewed && <small><ShieldCheck size={13}/> Reviewed</small>}</div><div className="member-body"><p className="member-place">{member.city || "Private location"}{member.age ? ` · ${member.age}` : ""}</p><h3>{member.displayName}</h3><p>{member.bio}</p><div className="pills">{member.interests.slice(0, 3).map((interest) => <span key={interest}>{interest}</span>)}</div><Button size="sm" variant="outline" onClick={() => void request(member)}>Send a request <ChevronRight size={14}/></Button><div className="member-safety"><button onClick={() => void safetyAction(member, "report")}>Report</button><button onClick={() => void safetyAction(member, "block")}>Block</button></div></div></article>)}</div>{!members.length && <div className="empty-state">No visible members match those filters yet. Try a broader search.</div>}</PageShell>;
}

function Safety() { return <PageShell eyebrow="SAFETY GUIDELINES" title="Respect is the price of entry."><div className="safety-layout"><div><ShieldCheck size={42}/><h2>Keep every interaction human.</h2><p>Only create a profile for yourself. Ask before moving a conversation elsewhere. Take time to build trust and leave any interaction that feels uncomfortable.</p></div><ol><li><b>Be genuine.</b> Use current, accurate details and your own photos.</li><li><b>Honour consent.</b> A request, a conversation and any personal information are never owed.</li><li><b>Stay private.</b> Do not share passwords, banking details or private images. We never ask for them.</li><li><b>Speak up.</b> Use report and block tools or contact support if someone behaves inappropriately.</li></ol></div></PageShell>; }

function Policy({ type }: { type: "privacy" | "terms" | "refund" | "faq" | "contact" }) {
  const content = {
    privacy: ["Privacy Policy", "We collect account, profile and safety information only to run the club, protect members and meet legal obligations. You control profile visibility, may block members and may request account deletion. We do not sell personal information."],
    terms: ["Terms of Use", "You must be at least 18, use your true identity and participate with respect and consent. We may restrict accounts that violate safety rules. Membership provides access to a service, not a guaranteed friendship, relationship, response or financial outcome."],
    refund: ["Refund Policy", "Refunds are handled manually after review where applicable. Contact support with your reference ID and reason. Approved refunds are processed to the original verified channel where possible; timing depends on the receiving institution. No automated payment gateway is used."],
    faq: ["Frequently asked questions", "Who can join? Adults 18+ who want genuine, respectful friendship. Can I control visibility? Yes — profile, city, activity and requests each have privacy controls. How do I report someone? Use the report action from the member area or send a safety support ticket. Is friendship guaranteed? No. We provide a careful place to meet, not a promise of any outcome."],
    contact: ["Contact & support", "For account, safety or membership help, sign in and open a support ticket. If you are in immediate danger, contact local emergency services."],
  } as const;
  const [title, text] = content[type]; return <PageShell eyebrow={type.toUpperCase()} title={title}><article className="policy-card"><p>{text}</p></article></PageShell>;
}

let pendingSessionRefresh: Promise<{ accessToken: string }> | null = null;
function refreshSession(): Promise<{ accessToken: string }> {
  if (!pendingSessionRefresh) {
    pendingSessionRefresh = api<{ accessToken: string }>("/auth/refresh", { method: "POST" })
      .finally(() => { pendingSessionRefresh = null; });
  }
  return pendingSessionRefresh;
}

const registerCopy = {
  en: {
    eyebrow: "BECOME A MEMBER", title: "Start with a real introduction.",
    intro: "For adults 18+ only. By joining you confirm that the information is genuine and you will participate with consent and respect.",
    fullName: "Full name", email: "Email address", mobile: "Mobile number", dob: "Date of birth (DD-MM-YYYY)",
    password: "Password", confirm: "Confirm password", guidance: "Use at least 12 characters.",
    consent: "I am 18 or older, I am creating only my own genuine profile, and I agree to the Terms, Privacy Policy and Safety Guidelines.",
    loading: "Creating secure account…", create: "Create account", existing: "Already a member?", signin: "Sign in",
    successEyebrow: "EMAIL VERIFIED", successTitle: "Your next chapter starts here.",
    successBody: "Your email is verified. Continue to onboarding to shape your profile and privacy settings.",
    continue: "Continue to onboarding",
  },
  hi: {
    eyebrow: "सदस्य बनें", title: "एक अच्छे परिचय से शुरुआत करें।",
    intro: "केवल 18 वर्ष से अधिक आयु के लोगों के लिए। शामिल होकर आप पुष्टि करते हैं कि जानकारी सही है और आप सहमति व सम्मान के साथ भाग लेंगे।",
    fullName: "पूरा नाम", email: "ईमेल पता", mobile: "मोबाइल नंबर", dob: "जन्म तिथि (DD-MM-YYYY)",
    password: "पासवर्ड", confirm: "पासवर्ड की पुष्टि करें", guidance: "कम से कम 12 अक्षर इस्तेमाल करें।",
    consent: "मैं 18 वर्ष या उससे अधिक आयु का हूँ, केवल अपनी असली प्रोफ़ाइल बना रहा हूँ और नियम, गोपनीयता नीति व सुरक्षा दिशानिर्देशों से सहमत हूँ।",
    loading: "सुरक्षित खाता बनाया जा रहा है…", create: "खाता बनाएँ", existing: "पहले से सदस्य हैं?", signin: "साइन इन",
    successEyebrow: "ईमेल सत्यापित", successTitle: "आपकी नई शुरुआत यहाँ से है।",
    successBody: "आपका ईमेल सत्यापित है। प्रोफ़ाइल और गोपनीयता सेटिंग पूरी करने के लिए आगे बढ़ें।",
    continue: "ऑनबोर्डिंग जारी रखें",
  },
} as const;

function Register({ onRoute, setToken, lang, notify }: { onRoute: (route: string) => void; setToken: (token: string) => void; lang: Language; notify: (text: string, tone?: "good" | "bad") => void }) {
  const [loading, setLoading] = useState(false); const [identity, setIdentity] = useState(""); const [verified, setVerified] = useState(false); const successHeading = useRef<HTMLHeadingElement | null>(null); const t = registerCopy[lang];
  useEffect(() => { if (verified) successHeading.current?.focus(); }, [verified]);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); const password = String(form.get("password")); const dateOfBirth = dateOfBirthToIso(String(form.get("dateOfBirth") || "")); if (password !== form.get("confirmPassword")) { notify(lang === "hi" ? "पासवर्ड मेल नहीं खाते।" : "Passwords do not match.", "bad"); return; } if (!dateOfBirth) { notify(lang === "hi" ? "जन्म तिथि DD-MM-YYYY में दर्ज करें।" : "Enter a valid date of birth in DD-MM-YYYY format.", "bad"); return; } setLoading(true); try { await api("/auth/register", { method: "POST", body: JSON.stringify({ fullName: form.get("fullName"), mobile: form.get("mobile"), email: form.get("email"), password, dateOfBirth, consent: form.get("consent") === "on", language: lang }) }); setIdentity(String(form.get("email")).trim().toLowerCase()); notify(lang === "hi" ? "खाता बन गया। ईमेल में भेजा गया कोड दर्ज करें।" : "Account created. Enter the code sent to your email."); } catch (error) { notify(error instanceof Error ? error.message : (lang === "hi" ? "पंजीकरण विफल हुआ।" : "Registration failed."), "bad"); } finally { setLoading(false); } };
  const verify = async (code: string) => { const data = await api<{ accessToken: string }>("/auth/verify", { method: "POST", body: JSON.stringify({ identity, code }) }); setToken(data.accessToken); setVerified(true); };
  const resend = async () => { const data = await api<{ resendAvailableInSeconds: number }>("/auth/request-verification", { method: "POST", body: JSON.stringify({ identity }) }); return data.resendAvailableInSeconds; };
  if (verified) return <PageShell eyebrow={t.successEyebrow} title={t.successTitle} headingRef={successHeading}><div className="auth-card"><p>{t.successBody}</p><Button onClick={() => onRoute("panel")}>{t.continue}<ChevronRight size={16}/></Button></div></PageShell>;
  if (identity) return <PageShell eyebrow={lang === "hi" ? "ईमेल सत्यापन" : "VERIFY YOUR EMAIL"} title={lang === "hi" ? "अपना ईमेल सत्यापित करें।" : "Verify your email address."}><EmailVerification language={lang} email={identity} expiresInSeconds={600} resendAvailableInSeconds={60} onVerify={verify} onResend={resend} onChangeEmail={() => setIdentity("")}/></PageShell>;
  return <PageShell eyebrow={t.eyebrow} title={t.title}><div className="auth-card wide"><p>{t.intro}</p><form onSubmit={submit} className="form-grid"><label>{t.fullName}<input name="fullName" required minLength={2} autoComplete="name"/></label><label>{t.email}<input name="email" type="email" required autoComplete="email"/></label><label>{t.mobile}<input name="mobile" type="tel" placeholder="+91 63068 43661" required autoComplete="tel"/></label><label>{t.dob}<input name="dateOfBirth" type="text" inputMode="numeric" placeholder="20-01-2004" pattern="[0-9]{2}-[0-9]{2}-[0-9]{4}" maxLength={10} required autoComplete="bday"/></label><label>{t.password}<input name="password" type="password" required minLength={12} autoComplete="new-password" aria-describedby="password-guidance"/></label><label>{t.confirm}<input name="confirmPassword" type="password" required minLength={12} autoComplete="new-password"/></label><small id="password-guidance" className="full">{t.guidance}</small><label className="check-label full"><input type="checkbox" name="consent" required/> {t.consent}</label><div className="full"><Button type="submit" disabled={loading}>{loading ? t.loading : t.create}<ChevronRight size={16}/></Button></div></form><p className="form-foot">{t.existing} <button onClick={() => onRoute("login")}>{t.signin}</button></p></div></PageShell>;
}

function Login({ onRoute, setToken, setAdminSession, notify, initialReset = false, adminMode = false }: { onRoute: (route: string) => void; setToken: (token: string) => void; setAdminSession: (token: string, role: AdminRole) => void; notify: (text: string, tone?: "good" | "bad") => void; initialReset?: boolean; adminMode?: boolean }) {
  const resetParams = new URLSearchParams(location.hash.split("?")[1] || "");
  const [loading, setLoading] = useState(false); const [forgot, setForgot] = useState(initialReset); const [resetOtp, setResetOtp] = useState(resetParams.get("code") || ""); const [identity, setIdentity] = useState(resetParams.get("identity") || "");
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null); const [unverifiedMobile, setUnverifiedMobile] = useState(false); const [resendingVerification, setResendingVerification] = useState(false);
  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const submittedIdentity = String(form.get("identity")).trim();
    setLoading(true);
    try {
      if (adminMode) {
        const data = await api<{ accessToken: string; admin: { role: AdminRole } }>("/admin/auth/login", { method: "POST", body: JSON.stringify({ identity: submittedIdentity, password: form.get("password") }) });
        setAdminSession(data.accessToken, data.admin.role);
        notify("Welcome to the staff console.");
        return;
      }
      const data = await api<{ accessToken: string }>("/auth/login", { method: "POST", body: JSON.stringify({ identity: submittedIdentity, password: form.get("password") }) });
      await api("/me", {}, data.accessToken);
      setToken(data.accessToken);
      notify("Welcome back.");
      onRoute("panel");
    } catch (error) {
      if (error instanceof ApiError && error.code === "ACCOUNT_UNVERIFIED") {
        if (submittedIdentity.includes("@")) setVerificationEmail(submittedIdentity.toLowerCase());
        else setUnverifiedMobile(true);
      }
      notify(error instanceof Error ? error.message : "Could not sign in.", "bad");
    } finally { setLoading(false); }
  };
  const requestReset = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const email = String(new FormData(event.currentTarget).get("identity")); try { await api("/auth/forgot-password", { method: "POST", body: JSON.stringify({ identity: email }) }); setIdentity(email); setResetOtp(""); notify("If the account exists, a reset email has been sent."); } catch (error) { notify(error instanceof Error ? error.message : "Could not request reset.", "bad"); } };
  const reset = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); try { await api("/auth/reset-password", { method: "POST", body: JSON.stringify({ identity, code: form.get("code"), password: form.get("password") }) }); notify("Password updated. Sign in with your new password."); setForgot(false); } catch (error) { notify(error instanceof Error ? error.message : "Could not reset password.", "bad"); } };
  const requestVerification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim().toLowerCase();
    setResendingVerification(true);
    try {
      await api("/auth/request-verification", { method: "POST", body: JSON.stringify({ identity: email }) });
      setVerificationEmail(email);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not request a verification email.", "bad");
    } finally { setResendingVerification(false); }
  };
  const verifyEmail = async (code: string) => {
    if (!verificationEmail) return;
    const data = await api<{ accessToken: string }>("/auth/verify", { method: "POST", body: JSON.stringify({ identity: verificationEmail, code }) });
    await api("/me", {}, data.accessToken);
    setToken(data.accessToken);
    notify("Your email is verified. Welcome back.");
    onRoute("panel");
  };
  const resendVerification = async () => {
    if (!verificationEmail) return 0;
    const data = await api<{ resendAvailableInSeconds: number }>("/auth/request-verification", { method: "POST", body: JSON.stringify({ identity: verificationEmail }) });
    return data.resendAvailableInSeconds;
  };
  if (verificationEmail) return <PageShell eyebrow="EMAIL VERIFICATION" title="Verify your email before signing in."><EmailVerification language="en" email={verificationEmail} expiresInSeconds={600} resendAvailableInSeconds={0} onVerify={verifyEmail} onResend={resendVerification} onChangeEmail={() => setVerificationEmail(null)}/></PageShell>;
  if (unverifiedMobile) return <PageShell eyebrow="EMAIL VERIFICATION" title="Verify your email before signing in."><div className="auth-card"><p role="status">This account needs email verification. Enter the email address used for your account to resend the code.</p><form onSubmit={requestVerification}><label>Account email<input name="email" type="email" required autoComplete="email"/></label><Button type="submit" disabled={resendingVerification}>{resendingVerification ? "Sending…" : "Resend verification code"}</Button></form><button className="form-foot" onClick={() => setUnverifiedMobile(false)}>Back to sign in</button></div></PageShell>;
  if (forgot && identity) return <PageShell eyebrow="RESET PASSWORD" title="Set a new secure password."><div className="auth-card"><p>Use the one-time reset link from your email. If it has expired, request another.</p><form onSubmit={reset}><label>Six-digit code<input name="code" inputMode="numeric" pattern="[0-9]{6}" required defaultValue={resetOtp}/></label><label>New password<input name="password" type="password" minLength={12} required autoComplete="new-password"/></label><Button type="submit">Update password</Button></form></div></PageShell>;
  if (forgot) return <PageShell eyebrow="RESET PASSWORD" title="We’ll help you get back in."><div className="auth-card"><form onSubmit={requestReset}><label>Email or mobile<input name="identity" required/></label><Button type="submit">Send reset code</Button></form></div></PageShell>;
  return <PageShell eyebrow={adminMode ? "STAFF SIGN IN" : "WELCOME BACK"} title={adminMode ? "Sign in to your staff space." : "Sign in to your space."}><div className="auth-card"><form onSubmit={login}><label>Email or mobile<input name="identity" required autoComplete="username"/></label><label>Password<input name="password" type="password" required autoComplete="current-password"/></label><Button type="submit" disabled={loading}>{loading ? "Signing in…" : adminMode ? "Sign in as admin" : "Sign in"}<ChevronRight size={16}/></Button></form>{adminMode ? <p className="form-foot"><button onClick={() => onRoute("login")}>Member sign in</button></p> : <><p className="form-foot"><button onClick={() => setForgot(true)}>Forgot password?</button> · <button onClick={() => onRoute("register")}>Create an account</button></p><p className="form-foot"><button onClick={() => onRoute("admin")}>Admin sign in</button></p></>}</div></PageShell>;
}

function Panel({ token, notify, onLogout, onProfileSaved }: { token: string; notify: (text: string, tone?: "good" | "bad") => void; onLogout: () => void; onProfileSaved: () => void }) {
  const [tab, setTab] = useState<"profile" | "requests" | "notifications" | "support">("profile"); const [requests, setRequests] = useState<RequestItem[]>([]); const [notifications, setNotifications] = useState<Array<{ _id: string; title: string; body?: string; readAt?: string }>>([]); const [membership, setMembership] = useState<{ isActive: boolean; expiresAt: string | null } | null>(null); const [loading, setLoading] = useState(false);
  const loadRequests = useCallback(async () => { try { const data = await api<{ data: RequestItem[] }>("/friendship-requests?direction=incoming", {}, token); setRequests(data.data); } catch { notify("Could not load requests.", "bad"); } }, [token, notify]);
  useEffect(() => { void api<{ isActive: boolean; expiresAt: string | null }>("/me/membership", {}, token).then(setMembership).catch((error) => notify(error instanceof Error ? error.message : "Could not load membership status.", "bad")); }, [token, notify]);
  useEffect(() => { if (tab === "requests") void loadRequests(); }, [tab, loadRequests]);
  useEffect(() => { if (tab === "notifications") void api<{ data: Array<{ _id: string; title: string; body?: string; readAt?: string }> }>("/notifications", {}, token).then((data) => setNotifications(data.data)).catch(() => notify("Could not load notifications.", "bad")); }, [tab, token, notify]);
  const saveProfile = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); setLoading(true); const privacy = { showProfile: form.get("showProfile") === "on", showCity: form.get("showCity") === "on", showLastActive: form.get("showLastActive") === "on", allowFriendRequests: form.get("allowFriendRequests") === "on" }; try { await api("/me/profile", { method: "PUT", body: JSON.stringify({ displayName: form.get("displayName"), gender: form.get("gender"), city: form.get("city"), state: form.get("state"), country: form.get("country"), bio: form.get("bio"), interests: String(form.get("interests")).split(",").map((value) => value.trim()).filter(Boolean), languages: String(form.get("languages")).split(",").map((value) => value.trim()).filter(Boolean), preferences: { categories: [], ageMin: 18, ageMax: 80, locations: [], connectionScope: form.get("scope") }, privacy }) }, token); notify("Your profile and privacy choices are saved."); onProfileSaved(); } catch (error) { notify(error instanceof Error ? error.message : "Could not save profile.", "bad"); } finally { setLoading(false); } };
  const respond = async (id: string, status: "ACCEPTED" | "REJECTED") => { try { await api(`/friendship-requests/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }, token); setRequests((items) => items.filter((item) => item._id !== id)); notify(status === "ACCEPTED" ? "Friendship request accepted." : "Friendship request declined."); } catch (error) { notify(error instanceof Error ? error.message : "Could not update request.", "bad"); } };
  const support = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement); try { await api("/support-tickets", { method: "POST", body: JSON.stringify({ subject: form.get("subject"), message: form.get("message"), category: form.get("category") }) }, token); notify("Support request sent. Thank you for speaking up."); formElement.reset(); } catch (error) { notify(error instanceof Error ? error.message : "Could not send support request.", "bad"); } };
  const uploadPhoto = async (event: ChangeEvent<HTMLInputElement>) => { const photo = event.target.files?.[0]; if (!photo) return; const data = new FormData(); data.append("photo", photo); try { await api("/me/profile/photos", { method: "POST", body: data }, token); notify("Photo uploaded for review."); event.target.value = ""; } catch (error) { notify(error instanceof Error ? error.message : "Could not upload photo.", "bad"); } };
  const deleteAccount = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const formElement = event.currentTarget; const password = new FormData(formElement).get("password"); try { await api("/me/account", { method: "DELETE", body: JSON.stringify({ password }) }, token); notify("Your profile is hidden and deletion has been requested."); formElement.reset(); } catch (error) { notify(error instanceof Error ? error.message : "Could not request deletion.", "bad"); } };
  const markRead = async (id: string) => { try { await api(`/notifications/${id}/read`, { method: "PATCH" }, token); setNotifications((items) => items.map((item) => item._id === id ? { ...item, readAt: new Date().toISOString() } : item)); } catch { notify("Could not update notification.", "bad"); } };
  const logout = async () => { try { await api("/auth/logout", { method: "POST" }, token); onLogout(); notify("You have signed out."); } catch (error) { notify(error instanceof Error ? error.message : "Could not sign out.", "bad"); } };
  return <main className="panel"><div className="panel-head"><div><p className="eyebrow">MEMBER AREA</p><h1>Your space, on your terms.</h1></div><div className="panel-session-actions">{membership && <div className="membership-status"><Sparkles size={17}/>{membership.isActive ? `Membership active until ${new Date(membership.expiresAt!).toLocaleDateString()}` : "No active membership"}</div>}<Button size="sm" variant="outline" onClick={() => void logout()}>Sign out</Button></div></div><div className="panel-tabs"><button className={tab === "profile" ? "active" : ""} onClick={() => setTab("profile")}>Profile & privacy</button><button className={tab === "requests" ? "active" : ""} onClick={() => setTab("requests")}>Friendship requests</button><button className={tab === "notifications" ? "active" : ""} onClick={() => setTab("notifications")}>Notifications</button><button className={tab === "support" ? "active" : ""} onClick={() => setTab("support")}>Support & safety</button></div>{tab === "profile" && <section className="panel-card"><h2>Tell your story, selectively.</h2><form onSubmit={saveProfile} className="form-grid"><label>Display name<input name="displayName" required minLength={2}/></label><label>Gender<select name="gender" defaultValue="PREFER_NOT_TO_SAY"><option value="PREFER_NOT_TO_SAY">Prefer not to say</option><option value="WOMAN">Woman</option><option value="MAN">Man</option><option value="NON_BINARY">Non-binary</option></select></label><label>City<input name="city" required/></label><label>State<input name="state"/></label><label>Country<input name="country" defaultValue="India" required/></label><label>Connection scope<select name="scope" defaultValue="BOTH"><option value="BOTH">Domestic & international</option><option value="DOMESTIC">Domestic only</option><option value="INTERNATIONAL">International only</option></select></label><label className="full">About you<textarea name="bio" maxLength={600} placeholder="A few sincere lines about you…"/></label><label>Interests (comma separated)<input name="interests" placeholder="Books, walks, art"/></label><label>Languages (comma separated)<input name="languages" placeholder="Hindi, English"/></label><label>Profile photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void uploadPhoto(event)}/><small>JPEG, PNG or WebP, up to 5 MB. Uploads are checked before use.</small></label><fieldset className="privacy-fields full"><legend>Privacy controls</legend><label className="check-label"><input type="checkbox" name="showProfile" defaultChecked/> Show my profile in discovery</label><label className="check-label"><input type="checkbox" name="showCity" defaultChecked/> Show my city</label><label className="check-label"><input type="checkbox" name="showLastActive" defaultChecked/> Show last active time</label><label className="check-label"><input type="checkbox" name="allowFriendRequests" defaultChecked/> Allow friendship requests</label></fieldset><div className="full"><Button type="submit" disabled={loading}>{loading ? "Saving…" : "Save profile"}<Check size={16}/></Button></div></form></section>}{tab === "requests" && <section className="panel-card"><h2>Friendship requests</h2><p>Accept only when you feel comfortable. Declining is always okay.</p><div className="request-list">{requests.length ? requests.map((item) => <article key={item._id}><div><b>{item.sender?.fullName || "Member"}</b><p>{item.message || "Would like to connect respectfully."}</p></div><div><Button size="sm" onClick={() => void respond(item._id, "ACCEPTED")}>Accept</Button><Button size="sm" variant="outline" onClick={() => void respond(item._id, "REJECTED")}>Decline</Button></div></article>) : <div className="empty-state">No pending requests right now.</div>}</div></section>}{tab === "notifications" && <section className="panel-card"><h2>Notifications</h2><div className="request-list">{notifications.length ? notifications.map((item) => <article key={item._id}><div><b>{item.title}</b><p>{item.body || ""}</p></div>{!item.readAt && <Button size="sm" variant="outline" onClick={() => void markRead(item._id)}>Mark read</Button>}</article>) : <div className="empty-state">You are all caught up.</div>}</div></section>}{tab === "support" && <section className="panel-card support-panel"><h2>Support and safety</h2><p>Use this for account help, safety concerns or reporting a member. You may report or block members from the discovery cards.</p><form onSubmit={support}><label>Topic<select name="category" defaultValue="GENERAL"><option value="GENERAL">General help</option><option value="SAFETY">Safety concern</option><option value="ACCOUNT">Account help</option><option value="MEMBERSHIP">Membership help</option></select></label><label>Subject<input name="subject" minLength={5} required/></label><label>How can we help?<textarea name="message" minLength={10} required/></label><Button type="submit">Send to support <ChevronRight size={16}/></Button></form><details className="danger-zone"><summary>Request account deletion</summary><p>Your profile will immediately be hidden and the account will be queued for deletion. Contact support within 30 days if you change your mind.</p><form onSubmit={deleteAccount}><label>Confirm with password<input name="password" type="password" required autoComplete="current-password"/></label><Button type="submit" variant="ruby">Request deletion</Button></form></details></section>}</main>;
}

function Footer({ onRoute }: { onRoute: (route: string) => void }) { return <footer className="site-footer"><div className="footer-brand"><span className="brand-seal">L</span><b>Lovely Friendship Club</b><p>Adult-only, consent-first social membership.</p></div><div><b>Explore</b><button onClick={() => onRoute("about")}>About</button><button onClick={() => onRoute("categories")}>Categories</button><button onClick={() => onRoute("safety")}>Safety</button></div><div><b>Important</b><button onClick={() => onRoute("privacy")}>Privacy</button><button onClick={() => onRoute("terms")}>Terms</button><button onClick={() => onRoute("refund")}>Refunds</button></div><div><b>Need support?</b><button onClick={() => onRoute("contact")}>Contact support</button></div><small>© {new Date().getFullYear()} Lovely Friendship Club. This website uses fictional development examples.</small></footer>; }

function App() {
  const [route, go] = useHashRoute(); const [lang, setLang] = useState<Language>("en"); const [token, setToken] = useState(""); const [authRestoring, setAuthRestoring] = useState(false); const [toast, notify] = useToast(); const sessionHandled = useRef(false);
  const [adminSession, setAdminSession] = useState<{ token: string; role: AdminRole } | null>(null);
  const acceptSessionToken = useCallback((value: string) => { sessionHandled.current = true; setToken(value); }, []);
  const acceptAdminSession = useCallback((value: string, role: AdminRole) => { setAdminSession({ token: value, role }); }, []);
  const invalidateAdminSession = useCallback(() => { setAdminSession(null); notify("Your staff session is not authorized. Sign in again.", "bad"); }, [notify]);
  useEffect(() => {
    if (route !== "panel" || token || sessionHandled.current) return;
    let active = true;
    setAuthRestoring(true);
    void refreshSession().then((session) => {
      if (active) acceptSessionToken(session.accessToken);
    }).catch((error) => {
      if (!(error instanceof ApiError) || !["UNAUTHENTICATED", "INVALID_TOKEN"].includes(error.code || "")) {
        if (active) notify(error instanceof Error ? error.message : "Could not restore your session.", "bad");
      }
    }).finally(() => { if (active) setAuthRestoring(false); });
    return () => { active = false; };
  }, [route, token, notify, acceptSessionToken]);
  useEffect(() => { const names: Record<string, string> = { home: "Meaningful connections", about: "About", membership: "Membership plans", categories: "Friendship categories", discover: "Member profiles", how: "How it works", register: "Join", login: "Sign in", admin: "Admin", "reset-password": "Reset password", panel: "My space", safety: "Safety guidelines" }; document.title = `${names[route] || "Lovely Friendship Club"} | Lovely Friendship Club`; window.scrollTo({ top: 0, behavior: "smooth" }); }, [route]);
  if (route === "admin") {
    return <div className="app-shell">{adminSession ? <AdminConsole token={adminSession.token} role={adminSession.role} onLogout={() => { void api("/auth/logout", { method: "POST" }, adminSession.token).then(() => { setAdminSession(null); notify("You have signed out."); }).catch((error: unknown) => notify(error instanceof Error ? error.message : "Could not sign out.", "bad")); }} onUnauthorized={invalidateAdminSession}/> : <Login onRoute={go} setToken={acceptSessionToken} setAdminSession={acceptAdminSession} notify={notify} adminMode/>}{toast && <div className={`toast ${toast.tone}`} role={toast.tone === "bad" ? "alert" : "status"}>{toast.tone === "good" ? <Check size={17}/> : <CircleHelp size={17}/>} {toast.text}</div>}</div>;
  }
  let page: ReactNode = <Home lang={lang} token={token} onRoute={go}/>;
  if (route === "about") page = <About/>;
  else if (route === "membership") page = <Membership onRoute={go}/>;
  else if (route === "categories") page = <Categories onRoute={go}/>;
  else if (route === "discover") page = <Discover token={token} onRoute={go} notify={notify}/>;
  else if (route === "how") page = <HowItWorks onRoute={go}/>;
  else if (route === "register") page = <Register onRoute={go} setToken={acceptSessionToken} lang={lang} notify={notify}/>;
  else if (route === "login" || route === "reset-password") page = <Login onRoute={go} setToken={acceptSessionToken} setAdminSession={acceptAdminSession} notify={notify} initialReset={route === "reset-password"}/>;
  else if (route === "panel") page = token ? <Panel token={token} notify={notify} onProfileSaved={() => go("home")} onLogout={() => { sessionHandled.current = true; setToken(""); go("home"); }}/> : authRestoring ? <main className="panel" aria-busy="true">Restoring your secure session…</main> : <Login onRoute={go} setToken={acceptSessionToken} setAdminSession={acceptAdminSession} notify={notify}/>;
  else if (route === "privacy" || route === "terms" || route === "refund" || route === "faq" || route === "contact") page = <Policy type={route}/>;
  else if (route === "safety") page = <Safety/>;
  return <div className="app-shell"><Header lang={lang} setLang={setLang} signedIn={Boolean(token)} onRoute={go}/>{page}<Footer onRoute={go}/>{toast && <div className={`toast ${toast.tone}`} role={toast.tone === "bad" ? "alert" : "status"}>{toast.tone === "good" ? <Check size={17}/> : <CircleHelp size={17}/>} {toast.text}</div>}</div>;
}

export default App;
