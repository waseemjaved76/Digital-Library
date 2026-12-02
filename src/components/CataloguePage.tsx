import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Book, Category } from '../types';
import { BookCard } from './BookCard';

interface CataloguePageProps {
  books: Book[];
  categories: Category[];
  initialSearch: string;
  initialCategory: string;
  focusCategoriesHeader?: boolean;
  onSelectBook: (bookId: number) => void;
}

export function CataloguePage({
  books,
  categories,
  initialSearch,
  initialCategory,
  focusCategoriesHeader = false,
  onSelectBook,
}: CataloguePageProps) {
  const [search, setSearch] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory || 'all');
  const [collectionTab, setCollectionTab] = useState<'all' | 'featured' | 'popular'>('all');

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    setSelectedCategory(initialCategory || 'all');
  }, [initialCategory]);

  const normalizedQuery = search.trim().toLowerCase();

  const filteredBooks = books.filter((b) => {
    if (selectedCategory !== 'all' && b.categorySlug !== selectedCategory) return false;
    if (collectionTab === 'featured' && !b.isFeatured) return false;
    if (collectionTab === 'popular' && !b.isPopular) return false;
    if (normalizedQuery) {
      const matches =
        b.title.toLowerCase().includes(normalizedQuery) ||
        b.author.toLowerCase().includes(normalizedQuery) ||
        b.categoryName.toLowerCase().includes(normalizedQuery) ||
        b.shortDescription.toLowerCase().includes(normalizedQuery);
      if (!matches) return false;
    }
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="pb-8 border-b border-[#E5E2DC] flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-[#0F5132] mb-1">
            {focusCategoriesHeader ? 'Subject Index' : 'Complete Digital Archive'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1917]">
            {focusCategoriesHeader ? 'Categories & Books' : 'All Library Books'}
          </h1>
          <p className="mt-2 text-sm text-[#57534E]">
            Browse all published PDF titles freely. Filter by category or search by title, author, or subject.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Title, author, or category..."
            className="w-full h-10 pl-10 pr-9 text-sm bg-white border border-[#D6D3CD] rounded-md text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#0F5132]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Bar + Collection Tabs */}
      <div className="py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E5E2DC]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              selectedCategory === 'all'
                ? 'bg-[#1C1917] text-white border-[#1C1917]'
                : 'bg-white text-[#57534E] border-[#E5E2DC] hover:text-[#1C1917]'
            }`}
          >
            All Categories ({books.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === cat.slug
                  ? 'bg-[#1C1917] text-white border-[#1C1917]'
                  : 'bg-white text-[#57534E] border-[#E5E2DC] hover:text-[#1C1917]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#F3F1EC] rounded-lg border border-[#E5E2DC] self-start lg:self-auto">
          {(['all', 'featured', 'popular'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setCollectionTab(tab)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize ${
                collectionTab === tab
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Results Count */}
      <div className="py-4 flex items-center justify-between text-xs text-[#57534E]">
        <span className="tabular-nums">
          Showing {filteredBooks.length} {filteredBooks.length === 1 ? 'book' : 'books'}
        </span>
        {(search || selectedCategory !== 'all' || collectionTab !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategory('all');
              setCollectionTab('all');
            }}
            className="text-[#0F5132] font-medium hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>

      {filteredBooks.length === 0 ? (
        <div className="py-16 text-center bg-white border border-[#E5E2DC] rounded-lg">
          <h3 className="font-display text-xl font-semibold text-[#1C1917]">No matching books found</h3>
          <p className="mt-2 text-sm text-[#57534E]">
            Try clearing your search terms or selecting another subject category.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategory('all');
              setCollectionTab('all');
            }}
            className="mt-5 px-4 py-2 text-sm font-medium rounded-md bg-[#0F5132] text-white cursor-pointer"
          >
            Show All Books
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredBooks.map((book) => (
            <BookCard key={book.id} book={book} onSelectBook={onSelectBook} />
          ))}
        </div>
      )}
    </div>
  );
}
