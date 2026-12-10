import Accordion from '@/components/dsfr/Accordion';
import { getHeaderHeight } from '@/utils/html';
import { trackEvent } from '@/utils/matomo';
import React from 'react';
import { EXERCISES, EXERCISES_INTRO, PATH_VALIDATION } from '../content/exercises';
import { Exercise } from '../content/types';
import RichText from '../RichText';
import { getExerciseTrackingName, TRACKING_CATEGORIES } from '../tracking';
import { useTutorialVideos } from '../useTutorialVideos';
import { VideoSelection } from '../VideoModal';
import classes from './index.module.scss';

// Matches the Collapse transition, after which the next exercise has reached its final position.
const COLLAPSE_TRANSITION_MS = 300;

interface ComponentProps {
    expandedId: string | null;
    onToggle: (id: string, expanded: boolean) => void;
    onPlay: (selection: VideoSelection) => void;
}

const Component: React.FC<ComponentProps> = ({ expandedId, onToggle, onPlay }: ComponentProps) => {
    const videos = useTutorialVideos();

    const toggleExercise = (exercise: Exercise, expanded: boolean) => {
        if (expanded) {
            trackEvent(TRACKING_CATEGORIES.exercises, 'Exercice ouvert', getExerciseTrackingName(exercise));
        }
        onToggle(exercise.id, expanded);
    };

    // Opening the next exercise closes the current one above it: scroll once the layout has settled.
    const openExercise = (exercise: Exercise) => {
        toggleExercise(exercise, true);
        setTimeout(() => {
            const element = document.getElementById(exercise.id);
            if (element) {
                // The button that was pressed is now inside a collapsed panel: move focus with the reader.
                element.querySelector<HTMLButtonElement>('.fr-accordion__btn')?.focus({ preventScroll: true });
                window.scrollTo({
                    top: element.getBoundingClientRect().top + window.scrollY - getHeaderHeight() - 16,
                    behavior: 'smooth',
                });
            }
        }, COLLAPSE_TRANSITION_MS);
    };

    return (
        <>
            <div className={classes.intro}>
                <h2 className="fr-sr-only">Faire les exercices</h2>
                <RichText blocks={EXERCISES_INTRO} />
            </div>

            <div className="fr-accordions-group">
                {EXERCISES.map((exercise, index) => {
                    const relatedVideos = exercise.relatedVideoIds
                        .map((videoId) => videos.find(({ id }) => id === videoId))
                        .filter((video) => video !== undefined);
                    const nextExercise = EXERCISES[index + 1];

                    return (
                        <Accordion
                            key={exercise.id}
                            id={exercise.id}
                            title={
                                <span className={classes.title}>
                                    <span className={classes.label}>{exercise.label}</span>
                                    <span>{exercise.title}</span>
                                </span>
                            }
                            expanded={expandedId === exercise.id}
                            onToggle={(expanded) => toggleExercise(exercise, expanded)}
                        >
                            <div className={classes.exercise}>
                                <p className={classes.objective}>{exercise.objective}</p>

                                {relatedVideos.length ? (
                                    <div className={classes.videos}>
                                        <p className={classes['videos-label']}>Vidéos à regarder avant l’exercice :</p>
                                        <ul className="fr-tags-group">
                                            {relatedVideos.map((video) => (
                                                <li key={video.id}>
                                                    <button
                                                        type="button"
                                                        className={`fr-tag fr-tag--icon-left fr-icon-play-circle-line ${classes.tag}`}
                                                        onClick={() => onPlay({ video, playlist: videos })}
                                                    >
                                                        {videos.indexOf(video) + 1}. {video.title}
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                ) : null}

                                {exercise.sections.map((section) => (
                                    <section key={section.title} className={classes.section}>
                                        <h4>{section.title}</h4>
                                        <RichText
                                            blocks={section.blocks}
                                            onAppLinkClick={(link) =>
                                                trackEvent(
                                                    TRACKING_CATEGORIES.exercises,
                                                    'Lien vers l’application',
                                                    `${exercise.label} - ${link.label}`,
                                                )
                                            }
                                            onChecklistComplete={() =>
                                                trackEvent(
                                                    TRACKING_CATEGORIES.exercises,
                                                    'Compteur d’actions complété',
                                                    getExerciseTrackingName(exercise),
                                                )
                                            }
                                        />
                                    </section>
                                ))}

                                {nextExercise ? (
                                    <div className={classes.next}>
                                        <button
                                            type="button"
                                            className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-right fr-icon-arrow-down-line"
                                            onClick={() => openExercise(nextExercise)}
                                        >
                                            {nextExercise.label} : {nextExercise.title}
                                        </button>
                                    </div>
                                ) : null}
                            </div>
                        </Accordion>
                    );
                })}
            </div>

            <section className={classes.validation}>
                <h3 className="fr-h6">Validation du parcours</h3>
                <RichText blocks={PATH_VALIDATION} />
            </section>
        </>
    );
};

export default Component;
