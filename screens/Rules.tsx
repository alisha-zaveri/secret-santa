import { Santa } from '../components/Santa.tsx';
import { PageHead } from '../components/ui.tsx';

const RULES = [
  ['Add two wishlist items', 'Each one needs a photo, so your Santa knows what to look for.'],
  ["You can't buy what you added", 'Your own wishes are for someone else to pick.'],
  ["Claim the gift you're going to buy", 'Each person can claim only one gift, so choose the one you really want to buy.'],
  ['Buy a gift worth at least ₹500', "Please don't go below that, so everyone gets something nice."],
  ["Once you've bought it, mark it as purchased", "Do this only after you've bought the gift, because it can't be undone."],
  ['Hope for the best!', "You might receive a gift from your wishlist, but there's no guarantee."],
] as const;

export function Rules() {
  return (
    <>
      <PageHead title="Rules">Six things to know before you play Santa.</PageHead>
      <div className="rules">
        <ol>
          {RULES.map(([title, detail]) => (
            <li key={title}>
              <h2>{title}</h2>
              <p>{detail}</p>
            </li>
          ))}
        </ol>
        <div className="rules-santa">
          <p className="bubble">I've checked these twice.</p>
          <Santa mood="wave" />
        </div>
      </div>
    </>
  );
}
