export type EmailLanguage = "en" | "hi";
export type EmailTemplate = { subject: string; html: string; text: string };

const brand = "Lovely Friendship Club";

function layout(language: EmailLanguage, title: string, content: string): string {
  return `<!doctype html><html lang="${language}"><body style="margin:0;background:#f5f1e8;font-family:Arial,sans-serif;color:#26231f"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border:1px solid #e5dccb"><tr><td style="padding:28px 32px;background:#15151b;color:#f7f1e8"><p style="margin:0;color:#d4ad62;font-size:13px;letter-spacing:2px">${brand}</p><h1 style="margin:18px 0 0;font-size:26px">${title}</h1></td></tr><tr><td style="padding:32px;line-height:1.65">${content}<p style="margin:28px 0 0;color:#746c62;font-size:13px">If you did not request this, you can safely ignore this email.</p></td></tr></table></td></tr></table></body></html>`;
}

export function verificationEmail(code: string, language: EmailLanguage): EmailTemplate {
  const copy =
    language === "hi"
      ? {
          subject: "अपना ईमेल सत्यापित करें",
          heading: "आपका सत्यापन कोड",
          message: "अपना ईमेल सत्यापित करने के लिए यह 6 अंकों का कोड दर्ज करें। यह 10 मिनट में समाप्त हो जाएगा।",
          code: "सत्यापन कोड",
        }
      : {
          subject: "Verify your email",
          heading: "Your verification code",
          message: "Enter this 6-digit code to verify your email. It expires in 10 minutes.",
          code: "Verification code",
        };
  return {
    subject: `${copy.subject} | ${brand}`,
    html: layout(
      language,
      copy.heading,
      `<p>${copy.message}</p><p style="padding:16px;background:#f5f1e8;text-align:center;font-size:30px;letter-spacing:8px;font-weight:bold">${code}</p><p>${copy.code}</p>`,
    ),
    text: `${brand}\n${copy.heading}\n${copy.message}\n${copy.code}: ${code}`,
  };
}

export function welcomeEmail(language: EmailLanguage): EmailTemplate {
  const copy =
    language === "hi"
      ? {
          subject: "Lovely Friendship Club में आपका स्वागत है",
          heading: "आपका स्वागत है",
          message: "आपका ईमेल सत्यापित हो गया है। अब आप साइन इन करके अपनी प्रोफ़ाइल पूरी कर सकते हैं।",
        }
      : {
          subject: "Welcome to Lovely Friendship Club",
          heading: "Welcome to the club",
          message: "Your email is verified. Sign in to complete your profile and get started.",
        };
  return {
    subject: copy.subject,
    html: layout(language, copy.heading, `<p>${copy.message}</p>`),
    text: `${brand}\n${copy.heading}\n${copy.message}`,
  };
}

export function passwordResetEmail(link: string, language: EmailLanguage): EmailTemplate {
  const copy =
    language === "hi"
      ? {
          subject: "अपना पासवर्ड रीसेट करें",
          heading: "नया पासवर्ड सेट करें",
          message:
            "अपना पासवर्ड सुरक्षित रूप से बदलने के लिए नीचे दिए गए एक बार उपयोग होने वाले लिंक का उपयोग करें। लिंक 10 मिनट में समाप्त हो जाएगा।",
          action: "पासवर्ड सेट करें",
        }
      : {
          subject: "Reset your password",
          heading: "Set a new password",
          message: "Use this one-time link to securely set a new password. The link expires in 10 minutes.",
          action: "Set password",
        };
  return {
    subject: `${copy.subject} | ${brand}`,
    html: layout(
      language,
      copy.heading,
      `<p>${copy.message}</p><p style="margin:28px 0"><a href="${link}" style="display:inline-block;padding:14px 22px;background:#171820;color:#f7f1e8;text-decoration:none">${copy.action}</a></p>`,
    ),
    text: `${brand}\n${copy.heading}\n${copy.message}\n${link}`,
  };
}
