/**
 * Short marketing questions for customers who already said what they sell. One is asked at a
 * time, at most one a day, in this order. Answers: table buyer_answers, shown in the dashboard
 * under Analytics → What customers sell and on the customer's page in Audience.
 */
export type BuyerQuestion = {
  key: string
  title: string
  /** Column name in the dashboard and in Excel. */
  short: string
  /** More than one choice allowed. */
  many?: boolean
  choices: readonly string[]
}

const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
] as const

export const BUYER_QUESTIONS: readonly BuyerQuestion[] = [
  { key: "state", title: "Which state are you from?", short: "State", choices: STATES },
  {
    key: "sells_on",
    title: "Where do you sell?",
    short: "Sells on",
    many: true,
    choices: ["Amazon", "Flipkart", "Meesho", "My own website", "WhatsApp or Instagram", "My own shop", "Not selling yet"],
  },
  {
    key: "monthly_orders",
    title: "How many orders do you get in a month?",
    short: "Orders a month",
    choices: ["Not started yet", "1 to 50", "51 to 200", "201 to 1,000", "More than 1,000"],
  },
  {
    key: "found_us",
    title: "How did you find Direct2Hub?",
    short: "Found us through",
    choices: ["Google search", "Instagram", "YouTube", "WhatsApp", "A friend or another seller", "Somewhere else"],
  },
  {
    key: "wants",
    title: "What would help you sell more?",
    short: "Would help them",
    many: true,
    choices: ["New products every week", "Lower prices", "Faster delivery", "Better photos and videos", "Smaller order minimum", "Help to start selling online"],
  },
]

/** The next question this customer has not answered. */
export function nextQuestion(answered: readonly string[]): BuyerQuestion | null {
  return BUYER_QUESTIONS.find((question) => !answered.includes(question.key)) ?? null
}

/** The answer in the question's own order; null when it is not one of its choices. */
export function validAnswer(key: string, answers: readonly string[]): string[] | null {
  const question = BUYER_QUESTIONS.find((q) => q.key === key)
  if (!question || !answers.every((answer) => question.choices.includes(answer))) return null
  const chosen = question.choices.filter((choice) => answers.includes(choice))
  return chosen.length > 0 && (question.many || chosen.length === 1) ? chosen : null
}

/** While this cookie lives, no question is asked (set when one was shown, answered or put off). */
export const QUESTION_PAUSE_COOKIE = "d2h_question_pause"
export const QUESTION_PAUSE_SECONDS = 60 * 60 * 24
export const QUESTION_LATER_SECONDS = QUESTION_PAUSE_SECONDS * 7
