import "dotenv/config";
import { connectDatabase } from "../config/database.js";
import { Admin, Category, MembershipPlan, Profile, User, WebsiteSettings } from "../models/index.js";
import { hashSecret } from "../utils/security.js";

const fictional = [
  { fullName: "Aarav Mehta", displayName: "Aarav", email: "aarav.fictional@example.test", mobile: "+919000000101", city: "Mumbai", state: "Maharashtra", gender: "MAN", bio: "Fictional demo member who enjoys books, long walks and thoughtful conversation.", interests: ["Books", "Travel", "Music"] },
  { fullName: "Meera Kapoor", displayName: "Meera", email: "meera.fictional@example.test", mobile: "+919000000102", city: "Delhi", state: "Delhi", gender: "WOMAN", bio: "Fictional demo member interested in art, food trails and kind friendships.", interests: ["Art", "Food", "Culture"] },
  { fullName: "Kabir Shah", displayName: "Kabir", email: "kabir.fictional@example.test", mobile: "+919000000103", city: "Bengaluru", state: "Karnataka", gender: "MAN", bio: "Fictional demo member looking for respectful, curiosity-led connections.", interests: ["Technology", "Cycling", "Films"] },
];

async function seed(): Promise<void> {
  await connectDatabase();
  const passwordHash = await hashSecret("FictionalDemoPass!2026");
  for (const item of fictional) {
    const user = await User.findOneAndUpdate({ email: item.email }, { $setOnInsert: { fullName: item.fullName, email: item.email, mobile: item.mobile, passwordHash, dateOfBirth: new Date("1990-06-15"), isAdultVerified: true, isEmailVerified: true, isMobileVerified: true, consentAcceptedAt: new Date() } }, { new: true, upsert: true });
    await Profile.findOneAndUpdate({ user: user._id }, { $set: { displayName: item.displayName, gender: item.gender, city: item.city, state: item.state, country: "India", bio: item.bio, interests: item.interests, languages: ["English", "Hindi"], preferences: { connectionScope: "BOTH", ageMin: 21, ageMax: 55, categories: ["Meaningful friendship"], locations: [] }, privacy: { showProfile: true, showCity: true, showLastActive: true, allowFriendRequests: true }, verification: { photoReviewed: true, identityAttested: true }, status: "ACTIVE" } }, { new: true, upsert: true });
  }
  await MembershipPlan.bulkWrite([
    { updateOne: { filter: { slug: "welcome" }, update: { $set: { name: "Welcome", slug: "welcome", description: "Start exploring a more thoughtful social circle.", durationDays: 30, price: 0, features: ["Create a private profile", "Discover members", "Safety tools"], active: true, sortOrder: 1 } }, upsert: true } },
    { updateOne: { filter: { slug: "circle" }, update: { $set: { name: "Circle", slug: "circle", description: "For people who want to build a lasting circle of friends.", durationDays: 90, price: 999, features: ["Everything in Welcome", "Enhanced discovery", "Priority support"], active: true, sortOrder: 2 } }, upsert: true } },
    { updateOne: { filter: { slug: "signature" }, update: { $set: { name: "Signature", slug: "signature", description: "A considered membership for international and domestic connections.", durationDays: 365, price: 2999, features: ["Everything in Circle", "International categories", "Priority review"], active: true, sortOrder: 3 } }, upsert: true } },
  ]);
  await Category.bulkWrite([
    "Meaningful friendship", "Travel companions", "Culture & arts", "Wellness circle", "Professional peers", "Global pen pals"
  ].map((name, index) => ({ updateOne: { filter: { slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "") }, update: { $set: { name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, ""), description: `A respectful space for ${name.toLowerCase()}.`, scope: index === 5 ? "INTERNATIONAL" : "BOTH", active: true, icon: ["✦", "◎", "◈", "☼", "◇", "◌"][index] } }, upsert: true } })));
  await WebsiteSettings.findOneAndUpdate({ key: "default" }, { $set: { siteName: "Lovely Friendship Club", supportWhatsapp: "https://wa.me/910000000000", payment: { channels: ["whatsapp", "telegram"], refundPolicyUrl: "/refund-policy" } } }, { upsert: true });
  await Admin.findOneAndUpdate({ email: "admin.fictional@example.test" }, { $setOnInsert: { name: "Fictional Administrator", email: "admin.fictional@example.test", passwordHash, role: "SUPER_ADMIN", active: true } }, { upsert: true });
  console.log("Seeded fictional development records. Demo password is documented only for local development.");
  process.exit(0);
}
void seed().catch((error) => { console.error(error); process.exit(1); });
