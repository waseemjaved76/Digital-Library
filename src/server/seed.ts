import fs from 'fs';
import { count, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { books, categories, websiteSettings } from '../db/schema.ts';
import { ensureSamplePdfOnDisk } from './storage.ts';

let seedPromise: Promise<void> | null = null;

const SAMPLE_CATEGORIES = [
  {
    name: 'Software Engineering',
    slug: 'software-engineering',
    description: 'Systems architecture, distributed computing, and software craftsmanship.',
  },
  {
    name: 'History & Civilization',
    slug: 'history-civilization',
    description: 'Scholarly works on South Asian heritage, science, and cultural history.',
  },
  {
    name: 'Economics & Finance',
    slug: 'economics-finance',
    description: 'Macroeconomic policy, public finance, and modern markets.',
  },
  {
    name: 'Urdu Literature',
    slug: 'urdu-literature',
    description: 'Classical poetry, literary criticism, and translated prose anthologies.',
  },
  {
    name: 'Data Science & AI',
    slug: 'data-science-ai',
    description: 'Statistical modeling, applied machine learning, and data systems.',
  },
  {
    name: 'Design & Architecture',
    slug: 'design-architecture',
    description: 'Editorial typography, spatial design, and architectural studies.',
  },
];

interface SeedBookDef {
  title: string;
  author: string;
  publisher: string;
  publicationYear: number;
  categorySlug: string;
  language: string;
  pages: number;
  shortDescription: string;
  fullDescription: string;
  coverImageUrl: string | null;
  coverPalette: string;
  pdfStorageKey: string;
  pdfOriginalName: string;
  isFeatured: boolean;
  isPopular: boolean;
}

const SAMPLE_BOOKS: SeedBookDef[] = [
  {
    title: 'Distributed Systems Architecture',
    author: 'Tariq Mahmood',
    publisher: 'Beacon Technical Press',
    publicationYear: 2025,
    categorySlug: 'software-engineering',
    language: 'English',
    pages: 384,
    shortDescription:
      'A practical guide to consensus protocols, fault-tolerant storage engines, and high-throughput service topologies.',
    fullDescription:
      'Distributed Systems Architecture examines how resilient backend platforms are designed from first principles. Covering replication logs, Raft consensus, backpressure control, and observability in production clusters, this volume bridges theoretical distributed computing with everyday engineering tradeoffs.',
    coverImageUrl: '/src/assets/images/cover_data_architecture_1796132297316.jpg',
    coverPalette: 'navy',
    pdfStorageKey: 'sample_distributed_systems_architecture.pdf',
    pdfOriginalName: 'Distributed-Systems-Architecture-Sample.pdf',
    isFeatured: true,
    isPopular: true,
  },
  {
    title: 'The Golden Age of Baghdad & Cordoba',
    author: 'Dr. Ayesha Siddiqui',
    publisher: 'Crescent Archival House',
    publicationYear: 2024,
    categorySlug: 'history-civilization',
    language: 'English',
    pages: 412,
    shortDescription:
      'Exploring centers of mathematics, optics, astronomy, and manuscript preservation between the 8th and 13th centuries.',
    fullDescription:
      'Tracing the translation movement of Bayt al-Hikma to the libraries of Andalusian Spain, Dr. Ayesha Siddiqui chronicles how scholars advanced algebra, observational astronomy, medicine, and architectural geometry through centuries of intellectual exchange.',
    coverImageUrl: '/src/assets/images/cover_islamic_golden_age_1796132298115.jpg',
    coverPalette: 'emerald',
    pdfStorageKey: 'sample_golden_age_baghdad_cordoba.pdf',
    pdfOriginalName: 'Golden-Age-Baghdad-Cordoba-Sample.pdf',
    isFeatured: true,
    isPopular: true,
  },
  {
    title: 'Fiscal Foundations of Emerging Markets',
    author: 'Kamran Qureshi',
    publisher: 'Indus Policy Institute',
    publicationYear: 2025,
    categorySlug: 'economics-finance',
    language: 'English',
    pages: 296,
    shortDescription:
      'An analytical study of monetary stability, export competitiveness, and domestic capital formation in South Asia.',
    fullDescription:
      'Fiscal Foundations of Emerging Markets unpacks balance-of-payments dynamics, sovereign debt management, and regional trade corridors. Grounded in empirical case studies across developing economies, it provides policymakers, analysts, and students with clear macroeconomic frameworks.',
    coverImageUrl: '/src/assets/images/cover_modern_economics_1796132297811.jpg',
    coverPalette: 'amber',
    pdfStorageKey: 'sample_fiscal_foundations_emerging_markets.pdf',
    pdfOriginalName: 'Fiscal-Foundations-Emerging-Markets-Sample.pdf',
    isFeatured: true,
    isPopular: false,
  },
  {
    title: 'Echoes of Classical Urdu Verse',
    author: 'Prof. Farhan Raza',
    publisher: 'Lahore Literary Guild',
    publicationYear: 2023,
    categorySlug: 'urdu-literature',
    language: 'English & Urdu',
    pages: 268,
    shortDescription:
      'Annotated translations and prosodic commentary on ghazals and nazms from Mir Taqi Mir to Faiz Ahmed Faiz.',
    fullDescription:
      'Echoes of Classical Urdu Verse pairs original couplets with nuanced English commentary, tracing metaphor, meter, and historical shifts across three centuries of South Asian literary tradition.',
    coverImageUrl: '/src/assets/images/cover_classical_urdu_poetry_1796132298283.jpg',
    coverPalette: 'olive',
    pdfStorageKey: 'sample_echoes_classical_urdu_verse.pdf',
    pdfOriginalName: 'Echoes-Classical-Urdu-Verse-Sample.pdf',
    isFeatured: false,
    isPopular: true,
  },
  {
    title: 'Clean TypeScript & Modular Craft',
    author: 'Zainab Farooq',
    publisher: 'Khyber Press',
    publicationYear: 2026,
    categorySlug: 'software-engineering',
    language: 'English',
    pages: 320,
    shortDescription:
      'Building maintainable full-stack applications with strict type boundaries, relational schemas, and defensive validation.',
    fullDescription:
      'Clean TypeScript & Modular Craft focuses on real-world backend and frontend boundary design. Learn how to structure domain-driven APIs, eliminate runtime type drift, secure file handling, and write resilient PostgreSQL data layers.',
    coverImageUrl: '/src/assets/images/cover_software_craft_1796132308039.jpg',
    coverPalette: 'crimson',
    pdfStorageKey: 'sample_clean_typescript_modular_craft.pdf',
    pdfOriginalName: 'Clean-TypeScript-Modular-Craft-Sample.pdf',
    isFeatured: true,
    isPopular: true,
  },
  {
    title: 'Applied Statistical Inference',
    author: 'Dr. Bilal Anwar',
    publisher: 'Karachi Quantitative Press',
    publicationYear: 2024,
    categorySlug: 'data-science-ai',
    language: 'English',
    pages: 348,
    shortDescription:
      'Bayesian estimation, causal inference, and hypothesis testing explained through real datasets and clear derivations.',
    fullDescription:
      'Designed for graduate students and applied data scientists, Applied Statistical Inference walks through likelihood models, hierarchical regression, and experimental design without sacrificing mathematical clarity.',
    coverImageUrl: null,
    coverPalette: 'slate',
    pdfStorageKey: 'sample_applied_statistical_inference.pdf',
    pdfOriginalName: 'Applied-Statistical-Inference-Sample.pdf',
    isFeatured: false,
    isPopular: true,
  },
  {
    title: 'Brick, Timber & Courtyard',
    author: 'Sanaullah Khan',
    publisher: 'Margalla Architectural Folio',
    publicationYear: 2024,
    categorySlug: 'design-architecture',
    language: 'English',
    pages: 224,
    shortDescription:
      'Climatic architecture, passive cooling geometries, and vernacular craft across historic urban neighborhoods.',
    fullDescription:
      'Brick, Timber & Courtyard documents centuries-old passive ventilation, shaded verandas, and masonry craft across South Asia, offering contemporary architects timeless strategies for sustainable urban housing.',
    coverImageUrl: null,
    coverPalette: 'bronze',
    pdfStorageKey: 'sample_brick_timber_courtyard.pdf',
    pdfOriginalName: 'Brick-Timber-Courtyard-Sample.pdf',
    isFeatured: false,
    isPopular: false,
  },
  {
    title: 'Quantitative Portfolio Risk',
    author: 'Nadia Humayun',
    publisher: 'Indus Policy Institute',
    publicationYear: 2025,
    categorySlug: 'economics-finance',
    language: 'English',
    pages: 280,
    shortDescription:
      'Factor models, tail-risk hedging, and liquidity stress testing for institutional fixed-income and equity desks.',
    fullDescription:
      'Quantitative Portfolio Risk bridges academic asset pricing with practical treasury and fund management constraints, detailing covariance estimation, drawdown limits, and regulatory capital modeling.',
    coverImageUrl: null,
    coverPalette: 'emerald',
    pdfStorageKey: 'sample_quantitative_portfolio_risk.pdf',
    pdfOriginalName: 'Quantitative-Portfolio-Risk-Sample.pdf',
    isFeatured: false,
    isPopular: false,
  },
];

async function runSeed(): Promise<void> {
  // 1. Seed Website Settings (reads optional payment account details from env, never hardcoded)
  const settingsCount = await db.select({ value: count() }).from(websiteSettings);
  if ((settingsCount[0]?.value ?? 0) === 0) {
    await db.insert(websiteSettings).values({
      siteName: 'Digital Books Library',
      currency: 'PKR',
      subscriptionFeePkr: 500,
      subscriptionDurationDays: 30,
      jazzcashTitle: process.env.JAZZCASH_TITLE || '',
      jazzcashNumber: process.env.JAZZCASH_NUMBER || '',
      easypaisaTitle: process.env.EASYPAISA_TITLE || '',
      easypaisaNumber: process.env.EASYPAISA_NUMBER || '',
      bankName: process.env.BANK_NAME || '',
      bankAccountTitle: process.env.BANK_ACCOUNT_TITLE || '',
      bankAccountNumber: process.env.BANK_ACCOUNT_NUMBER || '',
      bankIban: process.env.BANK_IBAN || '',
      supportEmail: process.env.SUPPORT_EMAIL || '',
      supportWhatsapp: process.env.SUPPORT_WHATSAPP || '',
    });
  }

  // 2. Seed Categories
  const categoryMap = new Map<string, number>();
  const existingCategories = await db.select().from(categories);
  for (const cat of existingCategories) {
    categoryMap.set(cat.slug, cat.id);
  }

  for (const cat of SAMPLE_CATEGORIES) {
    if (!categoryMap.has(cat.slug)) {
      const inserted = await db
        .insert(categories)
        .values(cat)
        .onConflictDoNothing()
        .returning();
      if (inserted[0]) {
        categoryMap.set(inserted[0].slug, inserted[0].id);
      } else {
        const fetched = await db
          .select()
          .from(categories)
          .where(eq(categories.slug, cat.slug))
          .limit(1);
        if (fetched[0]) categoryMap.set(fetched[0].slug, fetched[0].id);
      }
    }
  }

  // 3. Seed Sample Books (only if books table is empty)
  const bookCount = await db.select({ value: count() }).from(books);
  if ((bookCount[0]?.value ?? 0) === 0) {
    for (const item of SAMPLE_BOOKS) {
      const categoryId = categoryMap.get(item.categorySlug);
      if (!categoryId) continue;

      const catObj = SAMPLE_CATEGORIES.find((c) => c.slug === item.categorySlug);
      const pdfPath = await ensureSamplePdfOnDisk(item.pdfStorageKey, {
        title: item.title,
        author: item.author,
        publisher: item.publisher,
        publicationYear: item.publicationYear,
        category: catObj?.name || 'General',
        language: item.language,
        pages: item.pages,
        description: item.fullDescription,
      });

      const stats = fs.statSync(pdfPath);

      await db.insert(books).values({
        title: item.title,
        author: item.author,
        publisher: item.publisher,
        publicationYear: item.publicationYear,
        categoryId,
        language: item.language,
        pages: item.pages,
        shortDescription: item.shortDescription,
        fullDescription: item.fullDescription,
        coverImageUrl: item.coverImageUrl,
        coverPalette: item.coverPalette,
        pdfStorageKey: item.pdfStorageKey,
        pdfOriginalName: item.pdfOriginalName,
        pdfSizeBytes: stats.size,
        isPublished: true,
        isFeatured: item.isFeatured,
        isPopular: item.isPopular,
        isSample: true,
        downloadCount: 0,
      });
    }
  }
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}
