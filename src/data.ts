export type Product = {
  id: string;
  sku: string;
  name: string;
  price: number;
  originalPrice?: number;
  category: string;
  image: string;
  images: string[];
  color: string;
  stock: number;
  flags: string[];
  description: string;
  sizes: string[];
  sold?: number;
};

// Demo products cleared — add live items via the Admin panel / Neon DB.
export const PRODUCTS: Product[] = [];

export const COLLECTIONS = [
  { id: "casual", title: "CASUAL WEAR", pieces: 14, desc: "Textured overshirts, relaxed layers, and effortless weekend silhouettes.", image: "https://images.unsplash.com/photo-1488161628813-04466f872be2?w=600&auto=format&fit=crop&q=80", accent: "CAPSULE 01" },
  { id: "shirts", title: "SHIRTS", pieces: 18, desc: "Crisp poplin, breathable linen, and mandarin-collar tailored shirts.", image: "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=600&auto=format&fit=crop&q=80", accent: "CAPSULE 02" },
  { id: "tshirts", title: "T-SHIRTS", pieces: 12, desc: "Heavyweight 280 GSM combed cotton crewnecks and boxy streetwear drops.", image: "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800&auto=format&fit=crop&q=80", accent: "CAPSULE 03" },
  { id: "jeans", title: "JEANS & TROUSERS", pieces: 16, desc: "Tailored pleated trousers, straight-fit denim, and structured chinos.", image: "https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=600&auto=format&fit=crop&q=80", accent: "CAPSULE 04" },
];
