import { Star } from 'lucide-react';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  createReviewSchema,
  REVIEW_BODY_MAX,
  REVIEW_TITLE_MAX,
  type CreateReviewRequest,
  type ReviewDto,
} from '@bha/shared';
import { useCreateReview, useUpdateReview } from '../../api/reviews';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { ErrorSummary } from '../../components/ErrorSummary';
import { TextAreaField, TextField } from '../../components/TextField';
import { applyServerErrors, summaryItems, zodResolver } from '../../lib/form';
import styles from './Reviews.module.css';

interface ReviewFormValues {
  rating: number;
  title: string;
  body: string;
}

export interface ReviewFormProps {
  productId: number;
  /** Editing an existing review; omitted for a new one. */
  existing?: ReviewDto;
  onDone: (message: string) => void;
  onCancel: () => void;
}

const FIELDS = ['rating', 'title', 'body'] as const;

// Radio values arrive as strings (react-hook-form skips valueAsNumber on radios); the shared
// schema still decides validity.
const formSchema = z.preprocess(
  (v) => ({ ...(v as object), rating: Number((v as { rating?: unknown }).rating) || 0 }),
  createReviewSchema,
);
const STAR_VALUES = [1, 2, 3, 4, 5];

/** Write or edit a review (F-18). Validated with the shared schema; text is sent as plain text. */
export function ReviewForm({ productId, existing, onDone, onCancel }: ReviewFormProps) {
  const create = useCreateReview(productId);
  const update = useUpdateReview(productId);
  const summaryRef = useRef<HTMLDivElement>(null);
  const { register, handleSubmit, setError, watch, formState } = useForm<
    ReviewFormValues,
    unknown,
    CreateReviewRequest
  >({
    resolver: zodResolver(formSchema),
    defaultValues: {
      rating: existing?.rating ?? 0,
      title: existing?.title ?? '',
      body: existing?.body ?? '',
    },
    mode: 'onTouched',
  });
  const { errors, isSubmitting } = formState;
  const rating = Number(watch('rating')) || 0;
  const focusSummary = () => window.requestAnimationFrame(() => summaryRef.current?.focus());

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (existing) {
        await update.mutateAsync({ id: existing.id, body: values });
        onDone('Your review was updated.');
      } else {
        await create.mutateAsync(values);
        onDone('Thanks, your review is published.');
      }
    } catch (error) {
      applyServerErrors(error, setError, FIELDS);
      focusSummary();
    }
  }, focusSummary);

  const items = summaryItems(errors, (path) => `review-${path}`);
  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      {errors.root ? (
        <Banner ref={summaryRef} tone="danger" role="alert" title={errors.root.message} />
      ) : (
        <ErrorSummary ref={summaryRef} items={items} />
      )}
      <fieldset
        className={styles.starField}
        aria-describedby={errors.rating ? 'review-rating-error' : undefined}
      >
        <legend className={styles.legend}>Rating</legend>
        <div className={styles.starOptions}>
          {STAR_VALUES.map((n) => (
            <label key={n} className={styles.starOption}>
              <input
                type="radio"
                id={n === 1 ? 'review-rating' : undefined}
                className={styles.starRadio}
                value={n}
                {...register('rating')}
              />
              <Star
                aria-hidden="true"
                className={n <= rating ? `${styles.starIcon} ${styles.starOn}` : styles.starIcon}
              />
              <span className="visually-hidden">
                {n} {n === 1 ? 'star' : 'stars'}
              </span>
            </label>
          ))}
          <span className={styles.starText} aria-hidden="true">
            {rating > 0 ? `${rating} of 5` : 'Choose 1 to 5 stars'}
          </span>
        </div>
        {errors.rating && (
          <span id="review-rating-error" className={styles.fieldError}>
            {errors.rating.message}
          </span>
        )}
      </fieldset>
      <TextField
        id="review-title"
        label="Title"
        maxLength={REVIEW_TITLE_MAX}
        error={errors.title?.message}
        {...register('title')}
      />
      <TextAreaField
        id="review-body"
        label="Review"
        helper={`Plain text, up to ${REVIEW_BODY_MAX.toLocaleString('en-CA')} characters.`}
        maxLength={REVIEW_BODY_MAX}
        error={errors.body?.message}
        {...register('body')}
      />
      <div className={styles.formActions}>
        <Button
          type="submit"
          variant="primary"
          loading={isSubmitting}
          loadingLabel={existing ? 'Saving' : 'Posting'}
        >
          {existing ? 'Save review' : 'Post review'}
        </Button>
        <Button type="button" variant="tertiary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
