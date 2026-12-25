/** Package specifications and questions, worked out from the product itself so they never disagree with its options. */

type PackageProduct = {
  title: string
  attributes: Record<string, string> | null
  packaging_details: string | null
  variants: { label: string; attrs: Record<string, string> }[]
}

// jsonb does not keep the order of its keys.
const FIRST = ["Size", "Size in cm", "Width", "Length", "Ply", "Material", "Paper", "Outside colour", "Inside", "Colour"]
const rank = (name: string) => (FIRST.includes(name) ? FIRST.indexOf(name) : FIRST.length)

const valuesOf = (product: PackageProduct, name: string) => [
  ...new Set(product.variants.map((v) => v.attrs[name]).filter((value): value is string => Boolean(value))),
]

export function packageSpecs(product: PackageProduct): [string, string][] {
  const specs = Object.entries(product.attributes ?? {}).sort(([a], [b]) => rank(a) - rank(b))
  const packs = ["Pack", "Weight", "Length"].flatMap((name) => valuesOf(product, name))
  const sold = packs.length > 0 ? packs.join(", ") : product.packaging_details
  if (sold) specs.push(["Packs", sold])
  return specs
}

export function packageQuestions(product: PackageProduct): { question: string; answer: string }[] {
  const { title } = product
  const is = (pattern: RegExp) => pattern.test(title)
  const packs = ["Pack", "Weight", "Length"].flatMap((name) => valuesOf(product, name))
  const smallest = packs[0] ?? title.match(/\((\d+ [a-z]+)\)$/)?.[1] ?? "1 pack"
  const logoPacks = product.variants.filter((v) => v.attrs.Paper === "Logo printed").map((v) => v.attrs.Pack)
  const list: [string, string | null][] = [
    ["What is the smallest order?", is(/^sample/i)
      ? "One box. Order a sample to check the size and strength before you buy a full pack."
      : `The smallest pack is ${smallest}. There is no minimum order value.`],
    ["Can I get my logo printed?", logoPacks.length > 0
      ? `Yes. Choose "Logo printed". The minimum is ${logoPacks[0]}. After you order, our team asks for your logo file and sends the design for your approval before printing.`
      : is(/box|bag|tape/i) && !is(/^sample/i)
        ? "Not on this product. Mailer boxes marked “Your logo printed” can be printed, minimum 500 boxes."
        : null],
    ["Which size should I choose?", is(/\bbox\b/i) && !is(/pizza/i)
      ? "Measure your item at its widest points and add half an inch on every side for padding. “Find my size” on the Package page does this for you."
      : null],
    ["Can I get a size that is not listed?", is(/\bbox\b/i)
      ? "Yes. Open “Customise your box” on the Package page, enter your size and quantity, and our team sends you the price."
      : null],
    ["Should I choose 3-ply or 5-ply?", valuesOf(product, "Ply").length > 1
      ? "3-ply is enough for light and medium parcels. Choose a higher ply for heavy goods, stacking or long routes."
      : null],
    ["Is it safe for food?", is(/\bbox\b/i) && !is(/^sample/i)
      ? "It suits dry food that is already packed or wrapped. Ask us first if food will touch the box directly."
      : null],
    ["Is the bag waterproof?", is(/tamper-proof courier bag/i)
      ? "Yes, the plastic film keeps water out. For fragile items use a box, because a bag gives no cushioning."
      : is(/kraft paper courier bag/i)
        ? "No. Kraft paper resists light moisture only. Choose the tamper-proof plastic bag for rainy routes."
        : null],
    ["Can the bag be opened and closed again?", is(/courier bag/i)
      ? "No. Once sealed, opening it leaves visible damage, so your customer can see if someone opened the parcel."
      : null],
    ["Will this tape fit my tape gun?", is(/packing tape/i) ? "Yes, if your dispenser takes the standard 76 mm core." : null],
    ["How many boxes does one roll close?", is(/^2 inch x 100 metres.*tape/i)
      ? "About 130 to 150 average parcels, with one strip on the top and one on the bottom."
      : null],
    ["Which printer do I need?", is(/thermal label/i) ? "Any thermal label printer that takes this label width. No ink or ribbon is needed for direct thermal printers." : null],
    ["Which ply is right for me?", is(/corrugated sheet/i) ? "3-ply for cushioning, 5-ply for medium loads and 7-ply for heavy goods and pallets." : null],
    ["How much shredded paper do I need?", is(/shredded paper/i) ? "250 g suits a few gift boxes. Take 500 g or 1 kg for large hampers and regular use." : null],
    ["Is GST included in the price?", "Yes, the price on this page includes GST. You get a GST invoice with your order."],
    ["Do you deliver across India?", "Yes. Delivery is free and usually takes 3 to 10 business days, depending on your location."],
  ]
  return list.flatMap(([question, answer]) => (answer ? [{ question, answer }] : []))
}
