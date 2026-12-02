import { useState, type FormEvent } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { Book, Category, PublicSettings } from '../types';
import { BookCard } from './BookCard';

interface HomePageProps {
  books: Book[];
  categories: Category[];
  settings: PublicSettings;
  loading: boolean;
  onSelectBook: (bookId: number) => void;
  onSearchCatalogue: (query: string, categorySlug?: string) => void;
  onOpenSubscription: () => void;
}

export function HomePage({
  books,
  categories,
  settings,
  loading,
  onSelectBook,
  onSearchCatalogue,
  onOpenSubscription,
}: HomePageProps) {
  const [searchInput, setSearchInput] = useState('');
  const [shelfTab, setShelfTab] = useState<'latest' | 'popular'>('latest');

  const featuredBooks = books.filter((b) => b.isFeatured).slice(0, 3);
  const latestBooks = books.slice(0, 4);
  const popularBooks = books.filter((b) => b.isPopular).slice(0, 4);
  const activeShelf = shelfTab === 'latest' ? latestBooks : popularBooks.length > 0 ? popularBooks : latestBooks;

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    onSearchCatalogue(searchInput.trim(), 'all');
  };

  return (
    <div>
      {/* Editorial Split Hero */}
      <section className="border-b border-[#E5E2DC] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium tracking-wide text-[#0F5132] mb-3">
                Curated PDF Editions · Rs. {settings.subscriptionFeePkr} / {settings.subscriptionDurationDays} Days
              </p>

              <h1
                className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#1C1917] leading-[1.12] max-w-xl"
                style={{ textWrap: 'balance' }}
              >
                A quiet digital library built for deep reading.
              </h1>

              <p className="mt-5 text-base sm:text-lg text-[#57534E] leading-relaxed max-w-xl">
                Browse our complete catalogue freely. Activate one monthly PKR{' '}
                <span className="font-mono-tabular font-medium text-[#1C1917]">
                  {settings.subscriptionFeePkr}
                </span>{' '}
                membership via JazzCash, Easypaisa, or Bank Transfer to unlock unlimited PDF downloads.
              </p>

              <form onSubmit={handleSearch} className="mt-8 flex flex-col sm:flex-row gap-3 max-w-xl">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search books by title, author, or category..."
                    className="w-full h-11 pl-10 pr-4 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#0F5132]"
                  />
                </div>
                <button
                  type="submit"
                  className="h-11 px-6 text-sm font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Search Catalogue
                </button>
              </form>

              <div className="mt-6 flex flex-wrap items-center gap-6 text-sm">
                <button
                  type="button"
                  onClick={() => onSearchCatalogue('', 'all')}
                  className="inline-flex items-center gap-1.5 font-medium text-[#1C1917] hover:text-[#0F5132] transition-colors cursor-pointer"
                >
                  Browse All {books.length} Volumes
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="inline-flex items-center gap-1.5 font-medium text-[#0F5132] hover:underline cursor-pointer"
                >
                  View Monthly Membership
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] lg:min-h-[420px] rounded-lg overflow-hidden border border-[#E5E2DC] bg-[#ECE9E1]">
                <img
                  src="/src/assets/images/hero_digital_library_1796132296973.jpg"
                  alt="Digital Books Library reading room"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Books */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E5E2DC]">
          <div>
            <p className="text-xs font-medium text-[#57534E] mb-1">Editorial Selection</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1917]">
              Featured Books
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onSearchCatalogue('', 'all')}
            className="text-sm font-medium text-[#0F5132] hover:underline whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            View full catalogue
          </button>
        </div>

        {loading ? (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-[460px] bg-white border border-[#E5E2DC] rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {(featuredBooks.length > 0 ? featuredBooks : books.slice(0, 3)).map((book) => (
              <BookCard key={book.id} book={book} onSelectBook={onSelectBook} />
            ))}
          </div>
        )}
      </section>

      {/* Latest & Popular Shelf */}
      <section className="bg-white border-y border-[#E5E2DC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E5E2DC]">
            <div>
              <p className="text-xs font-medium text-[#57534E] mb-1">Catalogue Highlights</p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1917]">
                {shelfTab === 'latest' ? 'Latest Editions' : 'Popular Books'}
              </h2>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-[#F3F1EC] rounded-lg border border-[#E5E2DC] self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setShelfTab('latest')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  shelfTab === 'latest'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Latest Books
              </button>
              <button
                type="button"
                onClick={() => setShelfTab('popular')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  shelfTab === 'popular'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Popular Books
              </button>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {activeShelf.map((book) => (
              <BookCard key={book.id} book={book} onSelectBook={onSelectBook} />
            ))}
          </div>
        </div>
      </section>

      {/* Categories & Monthly Membership */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium text-[#57534E] mb-1">Browse by Subject</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1917] mb-6">
              Book Categories
            </h2>
            <div className="divide-y divide-[#E5E2DC] border-y border-[#E5E2DC] bg-white">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSearchCatalogue('', cat.slug)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-base font-semibold text-[#1C1917]">{cat.name}</p>
                    {cat.description && (
                      <p className="text-xs text-[#57534E] mt-0.5 line-clamp-1">{cat.description}</p>
                    )}
                  </div>
                  <span className="text-xs font-mono-tabular text-[#57534E] whitespace-nowrap shrink-0">
                    {cat.bookCount ?? 0} books
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#E5E2DC] rounded-lg p-7 sm:p-8">
            <p className="text-xs font-medium text-[#0F5132] mb-2">Monthly Membership</p>
            <h3 className="font-display text-2xl font-semibold text-[#1C1917]">
              Rs. <span className="font-mono-tabular">{settings.subscriptionFeePkr}</span> per month
            </h3>
            <p className="mt-2 text-sm text-[#57534E] leading-relaxed">
              One straightforward subscription unlocks every published PDF book in our digital archive for {settings.subscriptionDurationDays} days.
            </p>

            <ul className="mt-6 space-y-2.5 text-sm text-[#1C1917] border-t border-[#E5E2DC] pt-5">
              <li className="flex items-center justify-between">
                <span className="text-[#57534E]">Access Period</span>
                <span className="font-mono-tabular font-medium">
                  {settings.subscriptionDurationDays} Days
                </span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-[#57534E]">Book Downloads</span>
                <span className="font-medium">Unlimited PDFs</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-[#57534E]">Payment Methods</span>
                <span className="font-medium">JazzCash · Easypaisa · Bank</span>
              </li>
            </ul>

            <button
              type="button"
              onClick={onOpenSubscription}
              className="mt-7 w-full py-2.5 px-5 text-sm font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] transition-colors cursor-pointer"
            >
              Subscribe for Rs. {settings.subscriptionFeePkr}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
