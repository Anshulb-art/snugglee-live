begin;
create index if not exists owner_grants_revoked_by_idx on private.owner_grants(revoked_by) where revoked_by is not null;
commit;
