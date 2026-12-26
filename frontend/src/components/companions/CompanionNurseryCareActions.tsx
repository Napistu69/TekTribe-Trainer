import {
  CompanionCareActions,
  type CareFeedItem,
  type CompanionCareActionsProps,
} from './CompanionCareActions';

export type NurseryFeedItem = CareFeedItem;
export type CompanionNurseryCareActionsProps = Omit<CompanionCareActionsProps, 'careContext'>;

export function CompanionNurseryCareActions(props: CompanionNurseryCareActionsProps) {
  return <CompanionCareActions {...props} careContext="nursery" />;
}
