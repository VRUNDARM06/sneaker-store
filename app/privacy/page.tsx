import LegalPage from "@/components/LegalPage";

const CONTACT_EMAIL = "your-email@example.com";

export const metadata = { title: "Privacy policy | Sneaker Store" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="24 October 2026"
      sections={[
        {
          heading: "What we collect",
          paragraphs: [
            "When you create an account we collect your name, email address and password. Your password is stored in a scrambled (hashed) form by our login provider, so we cannot read it.",
            "When you shop we store your cart, your saved delivery addresses (name, phone number and address) and your order history.",
            "We do not store card numbers, CVV codes or UPI IDs. Payments in this store are simulated.",
          ],
        },
        {
          heading: "How we use it",
          paragraphs: [
            "We use your details to run your account, deliver your orders, show your order history and apply offers such as the first-order discount.",
            "We do not sell your personal data.",
          ],
        },
        {
          heading: "Cookies and similar storage",
          paragraphs: [
            "Your browser stores a login session so you stay signed in. We also use a simple analytics tool to count page visits.",
          ],
        },
        {
          heading: "Who handles your data",
          paragraphs: [
            "Our database and login system are provided by Supabase, which stores your data on our behalf. Website hosting and analytics are provided by Vercel when the site is online.",
          ],
        },
        {
          heading: "Your choices",
          paragraphs: [
            "You can change your name and password on your profile page, and remove saved addresses at checkout.",
            "You can delete your account on your profile page. This removes your personal details, cart and saved addresses. Past orders are kept for our records without your name and address.",
          ],
        },
        {
          heading: "Contact",
          paragraphs: [`Questions about your data? Email ${CONTACT_EMAIL}.`],
        },
      ]}
    />
  );
}
