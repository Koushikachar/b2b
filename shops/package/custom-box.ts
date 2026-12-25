/** Box styles the packaging partner makes to order; pictures in public/stores/package/style-<id>.webp. */
export const CUSTOM_BOX_STYLES = [
  { id: "universal", name: "Universal", use: "Shipping and storage" },
  { id: "mailer", name: "Mailer", use: "Gifts and online orders" },
  { id: "reverse-tuck", name: "Reverse tuck", use: "Small retail products" },
  { id: "bottom-lock", name: "Bottom lock", use: "Heavier products" },
  { id: "pizza", name: "Pizza", use: "Flat food boxes" },
  { id: "long", name: "Universal long", use: "Tall and long items" },
] as const

export type CustomBox = {
  sides: [string, string, string]
  unit: "inch" | "cm" | "mm"
  quantity: string
  ply: "3-ply" | "5-ply"
  colour: "Brown" | "White"
  printed: "No" | "Yes"
  style: (typeof CUSTOM_BOX_STYLES)[number]["id"]
  pincode: string
}

export const CUSTOM_BOX_MINIMUM = 100

export function inInches(side: number, unit: CustomBox["unit"]): number {
  return Math.round((unit === "inch" ? side : side / (unit === "cm" ? 2.54 : 25.4)) * 100) / 100
}

/** What is still missing or wrong, or null when the request can be sent. */
export function customBoxProblem(box: CustomBox): string | null {
  if (!box.sides.every((side) => Number(side) > 0)) return "Enter all three sides of the box."
  if (!(Number(box.quantity) >= CUSTOM_BOX_MINIMUM)) return `Enter a quantity of at least ${CUSTOM_BOX_MINIMUM} boxes.`
  if (box.pincode && !/^[1-9]\d{5}$/.test(box.pincode)) return "Enter a 6-digit pincode, or leave it empty."
  return null
}

/** The request as one line, for "Hi Direct2Hub Package, I'm interested in …". */
export function customBoxText(box: CustomBox): string {
  const style = CUSTOM_BOX_STYLES.find((s) => s.id === box.style)?.name ?? box.style
  return [
    `a custom ${style} box, ${box.sides.join(" x ")} ${box.unit}`,
    `${Number(box.quantity).toLocaleString("en-IN")} boxes`,
    box.ply,
    box.colour.toLowerCase(),
    box.printed === "Yes" ? "printed with my logo" : "not printed",
    ...(box.pincode ? [`delivery to ${box.pincode}`] : []),
  ].join(", ")
}
