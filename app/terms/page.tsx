import LegalPage from "@/components/LegalPage";

const CONTACT_EMAIL = "your-email@example.com";

export const metadata = { title: "Terms | Sneaker Store" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      updated="24 October 2026"
      sections={[
        {
          heading: "About this store",
          paragraphs: [
            "Sneaker Store is a practice project. Payments are simulated, no real money is charged and no real orders are shipped.",
          ],
        },
        {
          heading: "Your account",
          paragraphs: [
            "You are responsible for keeping your password safe and for what happens in your account. Please give accurate information when you register.",
            "We may suspend accounts that misuse the store or try to break it.",
          ],
        },
        {
          heading: "Orders and prices",
          paragraphs: [
            "Prices are shown in Indian rupees. Orders depend on stock, and if an item runs out we may cancel the order.",
          ],
        },
        {
          heading: "First-order offer",
          paragraphs: [
            "New customers get 10% off their first order with the coupon FIRST10, which is applied automatically. It can be used once per account. We may change or end the offer at any time.",
          ],
        },
        {
          heading: "Deleting your account",
          paragraphs: [
            "You can delete your account at any time from your profile page. The privacy policy explains what happens to your data.",
          ],
        },
        {
          heading: "Changes and contact",
          paragraphs: [
            "We may update these terms. The date at the top shows when they last changed.",
            `Questions? Email ${CONTACT_EMAIL}.`,
          ],
        },
      ]}
    />
  );
}
