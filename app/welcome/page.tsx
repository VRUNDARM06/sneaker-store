import Link from "next/link";

export const metadata = { title: "Welcome | Sneaker Store" };

const steps = [
  {
    title: "Pick your pair",
    text: "Browse the shop, choose a color and a UK size, and check the photos.",
  },
  {
    title: "Add it to your cart",
    text: "Your first order gets 10% off automatically with the coupon FIRST10.",
  },
  {
    title: "Check out",
    text: "Pay in any of six ways. Your delivery address is saved for next time.",
  },
];

export default function WelcomePage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 sm:px-8">
      <h1 className="text-5xl">Welcome to the team</h1>
      <p className="mt-4 max-w-xl text-lg text-gray-300">
        Your account is ready. Here is how it works.
      </p>

      <ol className="mt-10 space-y-6">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="rise flex gap-5 border-2 border-paper p-5"
            style={{ animationDelay: `${index * 120}ms` }}
          >
            <span className="font-display text-4xl text-gold">{index + 1}</span>
            <div>
              <h2 className="text-2xl">{step.title}</h2>
              <p className="mt-1 text-gray-300">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-10 flex flex-wrap gap-4">
        <Link
          href="/shop"
          className="bg-gold px-6 py-3 font-bold text-ink shadow-hard"
        >
          Start shopping
        </Link>
        <Link
          href="/profile"
          className="border-2 border-paper px-6 py-3 font-bold hover:bg-paper hover:text-ink"
        >
          View my profile
        </Link>
      </div>
    </main>
  );
}
