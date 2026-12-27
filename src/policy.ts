import type { Filters } from './catalogue'

// Identify limits before interpreting the action. A quantity edit may carry new restrictions.
const allergens =
  /\b(?:tree[ _-]?nuts?|nuts?|peanuts?|groundnuts?|gluten|wheat|dairy|milk|lactose|eggs?|soy(?:a|beans?)?|shellfish|shrimp|prawns?|cashews?|almonds?|sesame|fish|walnuts?|pistachios?)\b/g
export function requestPolicy(text: string) {
  const f: Filters = {}
  const avoid = new Set<string>()
  const negative =
    /\b(?:allerg\w*|intoleran\w*|without|avoid|excluding|exclude|free of|no|cannot (?:eat|have|tolerate)|can't (?:eat|have|tolerate)|sensitive to|bina)\b/
  for (const m of text.matchAll(allergens)) {
    const before =
      text
        .slice(0, m.index)
        .split(/[.;!?]|\b(?:but|order|add|get me|bring me)\b/)
        .at(-1) ?? ''
    const after = text.slice(m.index! + m[0].length)
    if (
      negative.test(before.replace(/no (?:more|later|higher) than/g, '')) ||
      /^[ -]*(?:free|allerg\w*|intoleran\w*|nahi|ke bina)\b/.test(after) ||
      /^(?:,\s*| and | or )[\w ,_-]{1,40} (?:allergy|allergies|intolerance)\b/.test(after)
    )
      avoid.add(m[0].replace(/[_-]/g, ' '))
  }
  if (avoid.size) f.allergens = [...avoid]
  if (/\bjain\b/.test(text)) f.diet = 'jain'
  else if (/\beggetarian\b/.test(text)) f.diet = 'eggetarian'
  else if (/\b(veg|vegetarian|meatless)\b/.test(text) && !/\bnon[- ]?veg/.test(text)) f.veg = true
  for (const m of text.matchAll(
    /\b(no more than|not more than|no higher than|no more then|at most|under|below|within|budget(?: of| is)?|up to|less than|max(?:imum)?(?: of)?|cap(?:ped)? at|don't spend more than|do not spend more than|not over|no over|can only spend|don't exceed|limit(?: of| is)?)\s*[:=]?\s*(?:rs\.?|₹|inr)?\s*(\d[\d,]*(?:\.\d+)?)/g,
  )) {
    if (/^\s*(?:min|hr|hour)/.test(text.slice(m.index! + m[0].length))) continue
    const price = Number(m[2].replaceAll(',', '')) - (/^(under|below|less)/.test(m[1]) ? 0.01 : 0)
    f.max_price = Math.min(f.max_price ?? Infinity, Math.round(price * 100) / 100)
  }
  for (const m of text.matchAll(
    /(?:₹|rs\.?\s*|inr\s*)?(\d+(?:\.\d+)?)\s*(?:rupees?\s*)?(?:max(?:imum)?|or less|budget|tops)\b/g,
  ))
    f.max_price = Math.min(f.max_price ?? Infinity, Number(m[1]))
  for (const m of text.matchAll(/(\d+)\s*(?:min|minute)/g))
    f.max_eta = Math.min(f.max_eta ?? Infinity, Number(m[1]))
  const unclearAllergy = /\b(?:allerg\w*|intoleran\w*|sensitive to)\b/.test(text) && !avoid.size
  const stop =
    /\b(?:don't|do not|dont|never|not now|hold off|stop|no thanks|not yet|no need|mat karo|mat karna)\b/.test(
      text.replace(/\b(?:don't|do not) (?:spend more than|exceed)\b/g, ''),
    ) ||
    /^(?:nah|nope|wait|not|skip|cancel that)\b(?! more than)/.test(text) ||
    /^no[,!]/.test(text) ||
    /^yes\b.+\b(?:but|if|unless|except|only)\b/.test(text)
  const browse =
    /\b(?:how much|how long|what(?:'s| is) the price|price|cost|show|menu|shortlist|compare|list|find|suggest|recommend|browse|do you have|available|options|tell me|can i see|kitne|kitna)\b/.test(
      text,
    ) ||
    /^(?:what|which|is there|are there|does|do you|do they|do we|do i|is it|is the|could i see|can you tell)\b/.test(
      text,
    )
  return { f, unclearAllergy, stop, browse }
}
