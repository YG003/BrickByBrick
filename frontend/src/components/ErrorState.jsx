export function ErrorState({ message = 'Failed to load data', onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
      <div className="label-caps" style={{ color: '#b86a20' }}>Data unavailable</div>
      <p className="text-on-surface-muted text-sm max-w-xs">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="label-caps px-4 py-2 hover:text-primary transition-colors"
          style={{ border: '1px solid #c5d9d4', color: '#4a6861' }}
        >
          Retry
        </button>
      )}
    </div>
  )
}
