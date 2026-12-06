import type { IconName } from './ui';

// Match labels rather than palette styles, which are assigned in creation order.
const commonIcons: readonly [RegExp, IconName][] = [
  [/\b(grocer(?:y|ies)|supermarket)\b/, 'shopping-cart'],
  [/\b(food|dining|meals?|restaurants?|snacks?|lunch|dinner|breakfast)\b/, 'utensils'],
  [/\b(coffee|caf[eé]|drinks?)\b/, 'coffee'],
  [/\b(commut(?:e|ing)|transport(?:ation)?|transit|fares?|bus|jeepney|taxi|fuel|gas|parking)\b/, 'bus'],
  [/\b(essentials?|shopping|clothes|clothing)\b/, 'shopping-bag'],
  [/\b(rent|home|housing|household)\b/, 'home'],
  [/\b(bills?|utilities|electricity|water)\b/, 'zap'],
  [/\b(internet|wifi|wi-fi|data)\b/, 'wifi'],
  [/\b(phone|mobile|load)\b/, 'smartphone'],
  [/\b(health(?:care)?|medical|medicine|pharmacy)\b/, 'heart'],
  [/\b(education|school|tuition|books?)\b/, 'book-open'],
  [/\b(entertainment|movies?|cinema|leisure|games?|gaming)\b/, 'film'],
  [/\b(travel|vacation|holiday)\b/, 'map'],
  [/\b(gifts?|donations?)\b/, 'gift'],
  [/\b(savings?|investments?)\b/, 'dollar-sign'],
  [/\b(subscriptions?|memberships?)\b/, 'repeat'],
  [/^(others?|misc(?:ellaneous)?)(\s|$)/, 'more-horizontal'],
];

export function categoryIconName(label: string): IconName {
  const name = label.trim().toLowerCase();
  return commonIcons.find(([pattern]) => pattern.test(name))?.[1] ?? 'tag';
}
