export function BrowseLocks() {
  // Placeholder lock entries for skeleton layout
  const placeholders = Array.from({ length: 6 }, (_, i) => i)

  return (
    <main class="page-content">
      <div class="container">
        <div class="page-header">
          <h1 class="page-header__title">Browse Locks</h1>
          <p class="page-header__subtitle">
            Explore all active LP token locks on Base L2.
          </p>
        </div>

        {/* Filters — placeholder */}
        <div class="browse-filters card">
          <div class="filter-group">
            <label class="form-label">Search by token or address</label>
            <div class="skeleton form-skeleton" />
          </div>
          <div class="filter-group">
            <label class="form-label">Status</label>
            <div class="skeleton form-skeleton" style="width: 140px;" />
          </div>
        </div>

        {/* Lock Cards Grid — skeleton placeholders */}
        <div class="locks-grid">
          {placeholders.map((i) => (
            <div key={i} class="lock-card card">
              <div class="lock-card__header">
                <div class="skeleton lock-card__token-skeleton" />
                <div class="skeleton lock-card__badge-skeleton" />
              </div>
              <div class="lock-card__body">
                <div class="lock-detail">
                  <span class="lock-detail__label">Amount</span>
                  <div class="skeleton lock-detail__value-skeleton" />
                </div>
                <div class="lock-detail">
                  <span class="lock-detail__label">Unlocks</span>
                  <div class="skeleton lock-detail__value-skeleton" />
                </div>
                <div class="lock-detail">
                  <span class="lock-detail__label">Owner</span>
                  <div class="skeleton lock-detail__value-skeleton" />
                </div>
              </div>
              <div class="lock-card__footer">
                <div class="skeleton lock-card__btn-skeleton" />
              </div>
            </div>
          ))}
        </div>

        {/* Pagination placeholder */}
        <div class="pagination">
          <button class="btn btn-ghost" disabled>← Previous</button>
          <span class="pagination__info">Page 1</span>
          <button class="btn btn-ghost" disabled>Next →</button>
        </div>
      </div>
    </main>
  )
}
