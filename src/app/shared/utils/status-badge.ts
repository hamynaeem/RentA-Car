export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'Available':
    case 'Completed':
    case 'Paid':
      return 'badge-soft-success';
    case 'Confirmed':
    case 'Active':
    case 'Rented':
    case 'Partial':
      return 'badge-soft-primary';
    case 'Pending':
    case 'Reserved':
    case 'Maintenance':
    case 'Unpaid':
      return 'badge-soft-warning';
    case 'Cancelled':
    case 'Inactive':
    case 'Refunded':
      return 'badge-soft-danger';
    default:
      return 'badge-soft-secondary';
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
