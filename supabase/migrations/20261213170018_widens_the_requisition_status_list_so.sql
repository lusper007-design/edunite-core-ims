alter table public.emis_cross_dept_requests
  drop constraint if exists emis_cross_dept_requests_status_check;

alter table public.emis_cross_dept_requests
  add constraint emis_cross_dept_requests_status_check check (status = any (array[
    'Draft','Submitted','Under Review','Under CFO Review','CFO Reviewed',
    'Returned for Correction','Resubmitted','Forwarded to Executive Director',
    'Approved','Approved by Executive Director','Rejected',
    'Returned by Executive Director','In Progress','Completed','Verified',
    'Invoice Requested','Invoice Submitted','Invoice Received',
    'Assigned','Cancelled','Closed'
  ]::text[]));