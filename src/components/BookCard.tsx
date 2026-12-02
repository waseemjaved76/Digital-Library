import type { Book } from '../types';
import { BookCoverArt } from './BookCoverArt';

interface BookCardProps {
  book: Book;
  onSelectBook: (bookId: number) => void;
}

export function BookCard({ book, onSelectBook }: BookCardProps) {
  return (
    <article className="group flex flex-col bg-white border border-[#E5E2DC] rounded-lg overflow-hidden transition-transform duration-200 hover:-translate-y-0.5">
      <button
        type="button"
        onClick={() => onSelectBook(book.id)}
        className="text-left block w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0F5132]"
      >
        <BookCoverArt
          title={book.title}
          author={book.author}
          categoryName={book.categoryName}
          coverImageUrl={book.coverImageUrl}
          coverPalette={book.coverPalette}
          className="border-0 border-b border-[#E5E2DC]"
        />
      </button>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-[#57534E] mb-1.5 flex-wrap">
            <span className="font-medium text-[#0F5132]">{book.categoryName}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{book.publicationYear}</span>
            {book.isSample && (
              <>
                <span aria-hidden="true">·</span>
                <span>Sample Edition</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelectBook(book.id)}
            className="text-left block w-full cursor-pointer"
          >
            <h3 className="font-display text-lg font-semibold text-[#1C1917] leading-snug group-hover:text-[#0F5132] transition-colors line-clamp-2">
              {book.title}
            </h3>
          </button>

          <p className="mt-1 text-sm font-medium text-[#57534E]">{book.author}</p>

          <p className="mt-2.5 text-sm text-[#57534E] leading-relaxed line-clamp-2">
            {book.shortDescription}
          </p>
        </div>

        <div className="pt-3 border-t border-[#E5E2DC] flex items-center justify-between gap-3">
          <span className="text-xs text-[#78716C] font-mono-tabular">
            {book.pages} pages · PDF
          </span>
          <button
            type="button"
            onClick={() => onSelectBook(book.id)}
            className="px-3.5 py-1.5 text-xs font-medium rounded-md border border-[#1C1917] text-[#1C1917] hover:bg-[#1C1917] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Details
          </button>
        </div>
      </div>
    </article>
  );
}
