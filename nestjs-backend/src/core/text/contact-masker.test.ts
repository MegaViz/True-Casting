/**
 * Masking corpus (≥ 200 cases): real evasion styles that must be caught and
 * everyday text (prices, dates, times, counts) that must be left alone.
 */
import { MASKS, maskContacts, normaliseText } from "./contact-masker";

const mobiles = [
  "9848022222",
  "7013456789",
  "8123456789",
  "6302123456",
  "9000012345",
];

function spaced(n: string): string[] {
  return [
    n,
    `+91${n}`,
    `+91 ${n}`,
    `0${n}`,
    `91${n}`,
    `${n.slice(0, 5)} ${n.slice(5)}`,
    `${n.slice(0, 5)}-${n.slice(5)}`,
    `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6)}`,
    `(${n.slice(0, 3)}) ${n.slice(3, 6)} ${n.slice(6)}`,
    n.split("").join(" "),
    n.split("").join("-"),
    n.split("").join("."),
    `${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5, 7)} ${n.slice(7)}`,
    `+91-${n.slice(0, 5)}-${n.slice(5)}`,
    n.split("").join("​"),
    n.split("").join("‍"),
  ];
}

const WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
];
const TELUGU = [
  "సున్నా",
  "ఒకటి",
  "రెండు",
  "మూడు",
  "నాలుగు",
  "ఐదు",
  "ఆరు",
  "ఏడు",
  "ఎనిమిది",
  "తొమ్మిది",
];
const HINDI = ["शून्य", "एक", "दो", "तीन", "चार", "पांच", "छह", "सात", "आठ", "नौ"];
const toWords = (n: string, dict: string[]) =>
  n
    .split("")
    .map((d) => dict[Number(d)])
    .join(" ");
const toScript = (n: string, base: number) =>
  n
    .split("")
    .map((d) => String.fromCodePoint(base + Number(d)))
    .join("");
const toKeycaps = (n: string) =>
  n
    .split("")
    .map((d) => `${d}️⃣`)
    .join("");
const toFullwidth = (n: string) =>
  n
    .split("")
    .map((d) => String.fromCodePoint(0xff10 + Number(d)))
    .join("");

const phoneCases: string[] = [];
for (const n of mobiles) {
  for (const variant of spaced(n))
    phoneCases.push(`call me on ${variant} tomorrow`);
  phoneCases.push(`my number ${toWords(n, WORDS)}`);
  phoneCases.push(`నా నంబర్ ${toWords(n, TELUGU)}`);
  phoneCases.push(`मेरा नंबर ${toWords(n, HINDI)}`);
  phoneCases.push(`${toScript(n, 0x0c66)} కి కాల్ చేయండి`);
  phoneCases.push(`${toScript(n, 0x0966)} पर कॉल करें`);
  phoneCases.push(`ping ${toKeycaps(n)}`);
  phoneCases.push(`whats up ${toFullwidth(n)}`);
}
phoneCases.push("double nine eight four triple two one five six");
phoneCases.push("nine nine eight four eight zero two two two two");
phoneCases.push("call 98480 22222 or 70134 56789");

const emailCases = [
  "mail me ravi.k@gmail.com",
  "RAVI@GMAIL.COM",
  "write to ravi_k+jobs@company.co.in",
  "ravi dot k at gmail dot com",
  "ravi (at) gmail (dot) com",
  "ravi [at] yahoo [dot] in",
  "ravi{at}outlook(dot)com",
  "ravi at the rate gmail",
  "contact ravi at gmail",
  "ravi @ gmail . com",
  "send cv to hr@studio.in",
  "my id is ravi123@rediffmail.com ok",
  "ravi.k​@gmail.com",
  "r.a.v.i@gmail.com",
  "talent.team@agency.io",
  "ravi at yahoo dot co dot in",
  "email: ravi@proton.me",
  "ravi@icloud.com is my mail",
  "x@y.co",
  "first.last@sub.domain.org",
];

const linkCases = [
  "https://instagram.com/ravi",
  "http://example.com",
  "www.ravifilms.in",
  "check bit.ly/3xyz",
  "wa.me/919848022222",
  "t.me/ravifans",
  "linktr.ee/ravi",
  "youtu.be/abcd123",
  "goo.gl/maps/xyz",
  "tinyurl.com/abc",
  "my site ravifilms.com",
  "portfolio at ravi.dev",
  "visit RAVI.IN",
  "chat.whatsapp.com/ABC",
  "fb.me/ravi",
  "ravishoots.store/collection",
  "https://drive.google.com/file/d/123",
  "go to studio.co.in/apply",
  "ravi.app/profile",
  "see ravi-k.online",
];

const handleCases = [
  "insta: ravi_k",
  "ig id ravi.k",
  "IG: ravi_k",
  "instagram handle is ravi_films",
  "follow @ravi.k",
  "@ravi_films on insta",
  "DM me on whatsapp",
  "dm me on insta",
  "message me on telegram",
  "text me on whatsapp",
  "call me on whatsapp",
  "ping me on ig",
  "reach me via instagram",
  "add me on snapchat",
  "find me on facebook",
  "telegram: ravifans",
  "snap - ravi_k",
  "fb = ravi.k.official",
  "whatsapp no: ravi",
  "tg @ravi",
];

const allowed = [
  "Budget is ₹15,000 per reel",
  "Rate ₹1,50,000 for 3 reels",
  "₹1,00,00,000 budget for the campaign",
  "Paying Rs. 25000 per day",
  "INR 45000 all inclusive",
  "50000/- per shoot",
  "Shoot on 12/05/2026",
  "Audition on 2026-05-12 at the studio",
  "Dates 12.05.2026 to 15.05.2026",
  "between 10:30 and 11:30",
  "Call time 7:00 AM",
  "I have 2 cats and 3 dogs",
  "Room 101, floor 3",
  "e.g. we need 5 reels",
  "look at this dot pattern",
  "We meet at 5 pm at the office",
  "Age 18-25 preferred",
  "Height 170 cm, weight 60 kg",
  "Need 2 reels and 3 stories",
  "Episode 12 of season 2",
  "Followers 12500 on Instagram",
  "Hit 1 million views",
  "Top 10 creators in 2025",
  "Shoot is 3 days long",
  "Pay 5k per post",
  "Rate card: reel 8000, story 3000",
  "Budget 2 lakh",
  "PIN code 500081",
  "Flat 302, Banjara Hills",
  "Order ID 4521",
  "Version 2.0 of the script",
  "We need dancers aged 20 to 28",
  "Call sheet at 6",
  "Mail the script by Friday",
  "Insta reels and YouTube shorts",
  "Instagram and YouTube creators wanted",
  "Contact the production office",
  "I can dance, act and sing",
  "My rate is negotiable",
  "Please send your portfolio",
  "Great work on the last campaign!",
  "Shoot location is Hyderabad",
  "Telugu and Hindi speakers",
  "నేను నటిని",
  "मैं अभिनेता हूँ",
  "Thanks a lot 🙏",
  "Price: 15,000 + GST",
  "GST 18% extra",
  "1 2 3 action!",
  "Scene 4, take 2",
];

describe("contact masker", () => {
  test("corpus has at least 200 cases", () => {
    expect(
      phoneCases.length +
        emailCases.length +
        linkCases.length +
        handleCases.length +
        allowed.length,
    ).toBeGreaterThanOrEqual(200);
  });

  test.each(phoneCases)("masks phone number: %s", (text) => {
    const result = maskContacts(text);
    expect(result.text).toContain(MASKS.number);
    expect(result.text).not.toMatch(/\d{6,}/);
    expect(result.hits).toBeGreaterThanOrEqual(1);
  });

  test.each(emailCases)("masks email: %s", (text) => {
    const result = maskContacts(text);
    expect(result.text).toContain(MASKS.email);
    expect(result.text).not.toMatch(/@[a-z]/i);
  });

  test.each(linkCases)("masks link: %s", (text) => {
    expect(maskContacts(text).text).toMatch(/\[(link|number|email) hidden\]/);
  });

  test.each(handleCases)("masks handle or contact intent: %s", (text) => {
    expect(maskContacts(text).text).toMatch(/\[(handle|link) hidden\]/);
  });

  test.each(allowed)("leaves ordinary text alone: %s", (text) => {
    const result = maskContacts(text);
    expect(result.hits).toBe(0);
    expect(result.changed).toBe(false);
    expect(result.text).toBe(normaliseText(text));
  });

  test("never re-masks existing placeholders and counts every hit", () => {
    const once = maskContacts("a ravi@gmail.com b 9848022222 c bit.ly/x");
    expect(once.hits).toBe(3);
    expect(maskContacts(once.text).hits).toBe(0);
  });

  test("strips zero-width characters during normalisation", () => {
    expect(normaliseText("he​llo﻿")).toBe("hello");
  });
});
