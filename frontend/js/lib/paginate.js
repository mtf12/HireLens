// Splitting a list into pages for the applicants table.

const PAGE_SIZE = 25;

// One page of the list plus what the footer needs: page number, page count, total and the first and last row numbers.
function paginate(list, page, size) {
  const items = list || [];
  const perPage = size > 0 ? size : PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const current = Math.min(Math.max(1, Math.floor(Number(page) || 1)), pages);
  const start = (current - 1) * perPage;
  const pageItems = items.slice(start, start + perPage);
  return {
    items: pageItems,
    page: current,
    pages,
    total: items.length,
    from: items.length ? start + 1 : 0,
    to: start + pageItems.length,
  };
}

if (typeof module !== 'undefined') {
  module.exports = { PAGE_SIZE, paginate };
}
