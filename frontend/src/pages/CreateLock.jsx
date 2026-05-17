export function CreateLock() {
  return (
    <main class="page-content">
      <div class="container">
        <div class="page-header">
          <h1 class="page-header__title">Create a Lock</h1>
          <p class="page-header__subtitle">
            Lock your LP tokens for a set duration. Connect your wallet to get started.
          </p>
        </div>

        <div class="create-layout">
          {/* Lock Form — placeholder */}
          <div class="card create-form">
            <h2 class="card-title">Lock Details</h2>

            <div class="form-group">
              <label class="form-label">LP Token Address</label>
              <div class="skeleton form-skeleton" />
              <p class="form-hint">Enter the LP token contract address you want to lock.</p>
            </div>

            <div class="form-group">
              <label class="form-label">Amount</label>
              <div class="skeleton form-skeleton" />
            </div>

            <div class="form-group">
              <label class="form-label">Unlock Date</label>
              <div class="skeleton form-skeleton" />
            </div>

            <div class="form-group">
              <label class="form-label">Beneficiary Address</label>
              <div class="skeleton form-skeleton" />
              <p class="form-hint">Who can withdraw after the lock expires (default: you).</p>
            </div>

            <div class="form-actions">
              <button class="btn btn-primary" disabled>
                Connect Wallet to Lock
              </button>
            </div>
          </div>

          {/* Summary Panel — placeholder */}
          <div class="card create-summary">
            <h2 class="card-title">Summary</h2>
            <div class="summary-row">
              <span class="summary-label">Token</span>
              <span class="summary-value">—</span>
            </div>
            <div class="summary-row">
              <span class="summary-label">Amount</span>
              <span class="summary-value">—</span>
            </div>
            <div class="summary-row">
              <span class="summary-label">Lock Until</span>
              <span class="summary-value">—</span>
            </div>
            <div class="summary-row">
              <span class="summary-label">Fee</span>
              <span class="summary-value">—</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
