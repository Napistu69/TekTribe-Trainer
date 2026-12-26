import {
  CompanionCareActions,
  type CareFeedItem,
  type CompanionCareActionsProps,
} from './CompanionCareActions';

export type CampFeedItem = CareFeedItem;
export type CompanionCampCareActionsProps = Omit<CompanionCareActionsProps, 'careContext'>;

export function CompanionCampCareActions(props: CompanionCampCareActionsProps) {
  return <CompanionCareActions {...props} careContext="camp" />;
}
