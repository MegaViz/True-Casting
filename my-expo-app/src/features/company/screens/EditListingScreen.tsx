import { useLocalSearchParams } from 'expo-router';

import { useOwnListing } from '@/api/company';
import { LoadingState, QueryView } from '@/components/ui';
import { ListingEditor } from '@/features/company/components/listing-editor/ListingEditor';

/** Listing editor for saved drafts and revisions. */
export default function EditListingRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const listing = useOwnListing(id);
  return (
    <QueryView query={listing} loading={<LoadingState style={{ flex: 1 }} />}>
      {(data) => <ListingEditor key={data.id} listing={data} />}
    </QueryView>
  );
}
