import { tr } from './i18n';
import { LIST_SEPARATOR, joinList, tc, tTerm } from '../../i18n';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { Box, Card, CardContent, Chip, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';

import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import MeetingRoomOutlinedIcon from '@mui/icons-material/MeetingRoomOutlined';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';

import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';

import {
    getMyRegistration,
    type EnrollmentItem,
    type RegistrationContext,
} from '../../api/studentRegistration';
import { shownCode } from '../../api/courseCode';

const DAYS = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
] as const;

const DAY_LABELS: Record<string, string> = {
    SUNDAY: tr('sunday'),
    MONDAY: tr('monday'),
    TUESDAY: tr('tuesday'),
    WEDNESDAY: tr('wednesday'),
    THURSDAY: tr('thursday'),
    FRIDAY: tr('friday'),
    SATURDAY: tr('saturday'),

    الأحد: tr('sunday'),
    الاثنين: tr('monday'),
    الثلاثاء: tr('tuesday'),
    الأربعاء: tr('wednesday'),
    الخميس: tr('thursday'),
    الجمعة: tr('friday'),
    السبت: tr('saturday'),
};

function getErrorMessage(error: unknown) {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as
            | {
                message?: string | string[];
                errors?: string[];
            }
            | undefined;

        if (data?.errors?.length) {
            return joinList(data.errors);
        }

        if (Array.isArray(data?.message)) {
            return joinList(data.message);
        }

        if (typeof data?.message === 'string') {
            return data.message;
        }
    }

    if (error instanceof Error) {
        return error.message;
    }

    return tc('anUnexpectedErrorOccurred');
}

function statusLabel(status?: string) {
    switch (status) {
        case 'DRAFT':
            return tr('draft');

        case 'PENDING':
            return tr('waitingForTheAdvisorsApproval');

        case 'APPROVED':
            return tr('approved');

        case 'CONFIRMED':
            return tr('confirmed');

        case 'REJECTED':
            return tr('rejected');

        case 'DROPPED':
            return tr('withdrawn');

        case 'CANCELLED':
            return tr('cancelled');

        default:
            return tr('notSpecified');
    }
}

function statusColor(
    status?: string,
):
    | 'default'
    | 'primary'
    | 'success'
    | 'warning'
    | 'error' {
    switch (status) {
        case 'APPROVED':
        case 'CONFIRMED':
            return 'success';

        case 'PENDING':
            return 'warning';

        case 'REJECTED':
        case 'CANCELLED':
            return 'error';

        case 'DRAFT':
            return 'primary';

        default:
            return 'default';
    }
}

interface ScheduleEntry {
    id: string;
    day: string;
    startTime: string;
    endTime: string;
    item: EnrollmentItem;
}

export default function StudentSchedulePage() {
    const [registration, setRegistration] =
        useState<RegistrationContext | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState<string | null>(null);

    useEffect(() => {
        let active = true;

        async function loadSchedule() {
            try {
                setLoading(true);
                setError(null);

                const data =
                    await getMyRegistration();

                if (!active) {
                    return;
                }

                if (data.success === false) {
                    setRegistration(data);

                    setError(
                        data.errors?.join(LIST_SEPARATOR) ??
                        tr('theClassScheduleCouldNotBe'),
                    );

                    return;
                }

                setRegistration(data);
            } catch (requestError) {
                if (active) {
                    setError(
                        getErrorMessage(requestError),
                    );
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        void loadSchedule();

        return () => {
            active = false;
        };
    }, []);

    const enrollment =
        registration?.enrollment ?? null;

    const items =
        enrollment?.items ?? [];

    const scheduleEntries =
        useMemo<ScheduleEntry[]>(() => {
            return items.flatMap((item) =>
                item.section.schedules.map(
                    (schedule) => ({
                        id: schedule.id,
                        day: schedule.day,
                        startTime:
                            schedule.startTime,
                        endTime:
                            schedule.endTime,
                        item,
                    }),
                ),
            );
        }, [items]);

    const totalCredits =
        useMemo(
            () =>
                items.reduce(
                    (total, item) =>
                        total +
                        Number(
                            item.course.credits ?? 0,
                        ),
                    0,
                ),
            [items],
        );

    const groupedByDay =
        useMemo(() => {
            const result = new Map<
                string,
                ScheduleEntry[]
            >();

            for (const entry of scheduleEntries) {
                const current =
                    result.get(entry.day) ?? [];

                current.push(entry);

                result.set(
                    entry.day,
                    current,
                );
            }

            for (const [, entries] of result) {
                entries.sort((a, b) =>
                    a.startTime.localeCompare(
                        b.startTime,
                    ),
                );
            }

            return result;
        }, [scheduleEntries]);

    const orderedDays =
        useMemo(() => {
            const knownDays =
                DAYS.filter((day) =>
                    groupedByDay.has(day),
                );

            const customDays = Array.from(
                groupedByDay.keys(),
            ).filter(
                (day) =>
                    !DAYS.includes(
                        day as (typeof DAYS)[number],
                    ),
            );

            return [
                ...knownDays,
                ...customDays,
            ];
        }, [groupedByDay]);

    if (loading) {
        return (
            <Box
                sx={{
                    minHeight: 420,
                    display: 'grid',
                    placeItems: 'center',
                }}
            >
                <Stack
                    spacing={2}
                    sx={{
                        alignItems: 'center',
                    }}
                >
                    <CircularProgress />

                    <Typography color="text.secondary">
                        {tr('loadingTheClassSchedule')}
                    </Typography>
                </Stack>
            </Box>
        );
    }

    if (
        !registration ||
        registration.success === false
    ) {
        return (
            <Box>
                <Typography
                    variant="h4"
                    sx={{ mb: 3 }}
                >
                    {tr('myClassSchedule')}
                </Typography>

                <Alert severity="error">
                    {error ??
                        tr('theClassScheduleCouldNotBe')}
                </Alert>
            </Box>
        );
    }

    return (
        <Box>
            <PageHeader icon={<CalendarMonthRoundedIcon />} tone="gold">
                <Box>
                    <Typography
                        variant="h4"
                        sx={{
                            fontSize: {
                                xs: 25,
                                md: 30,
                            },
                            mb: 0.8,
                        }}
                    >
                        {tr('myClassSchedule')}
                    </Typography>

                    <Typography
                        color="text.secondary"
                        sx={{ fontSize: 14 }}
                    >
                        {tTerm(registration.academicYear
                            ?.nameAr) ??
                            tr('level')}
                        {' • '}
                        {tTerm(registration.semester
                            ?.nameAr) ??
                            tr('semester2')}
                    </Typography>
                </Box>

                {enrollment && (
                    <Chip
                        label={statusLabel(
                            enrollment.status,
                        )}
                        color={statusColor(
                            enrollment.status,
                        )}
                        sx={{
                            minHeight: 36,
                            fontWeight: 700,
                        }}
                    />
                )}
            </PageHeader>

            {error && (
                <Alert
                    severity="error"
                    sx={{ mb: 2 }}
                >
                    {error}
                </Alert>
            )}

            {!enrollment && (
                <Alert
                    severity="info"
                    sx={{ mb: 2.5 }}
                >
                    {tr('theStudentHasNoCurrentRegistration')}
                </Alert>
            )}

            {enrollment?.status ===
                'PENDING' && (
                    <Alert
                        severity="warning"
                        sx={{ mb: 2.5 }}
                    >
                        {tr('yourRegistrationIsWaitingForThe')}
                    </Alert>
                )}

            {enrollment?.status ===
                'REJECTED' && (
                    <Alert
                        severity="error"
                        sx={{ mb: 2.5 }}
                    >
                        {tr('theRegistrationRequestWasRejectedBy')}
                    </Alert>
                )}

            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: {
                        xs: '1fr',
                        sm: 'repeat(2, 1fr)',
                        lg: 'repeat(4, 1fr)',
                    },
                    gap: 2,
                    mb: 3,
                }}
            >
                <Card>
                    <CardContent>
                        <Stack
                            direction="row"
                            spacing={1.5}
                            sx={{
                                alignItems: 'center',
                            }}
                        >
                            <MenuBookRoundedIcon color="primary" />

                            <Box>
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                >
                                    {tr('courses')}
                                </Typography>

                                <Typography
                                    variant="h5"
                                    sx={{
                                        fontWeight: 700,
                                    }}
                                >
                                    {items.length}
                                </Typography>
                            </Box>
                        </Stack>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent>
                        <Stack
                            direction="row"
                            spacing={1.5}
                            sx={{
                                alignItems: 'center',
                            }}
                        >
                            <SchoolOutlinedIcon color="primary" />

                            <Box>
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                >
                                    {tr('registeredHours')}
                                </Typography>

                                <Typography
                                    variant="h5"
                                    sx={{
                                        fontWeight: 700,
                                    }}
                                >
                                    {totalCredits}
                                </Typography>
                            </Box>
                        </Stack>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent>
                        <Stack
                            direction="row"
                            spacing={1.5}
                            sx={{
                                alignItems: 'center',
                            }}
                        >
                            <CalendarMonthRoundedIcon color="primary" />

                            <Box>
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                >
                                    {tr('studyDays')}
                                </Typography>

                                <Typography
                                    variant="h5"
                                    sx={{
                                        fontWeight: 700,
                                    }}
                                >
                                    {orderedDays.length}
                                </Typography>
                            </Box>
                        </Stack>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent>
                        <Stack
                            direction="row"
                            spacing={1.5}
                            sx={{
                                alignItems: 'center',
                            }}
                        >
                            <AccessTimeRoundedIcon color="primary" />

                            <Box>
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                >
                                    {tr('lectures')}
                                </Typography>

                                <Typography
                                    variant="h5"
                                    sx={{
                                        fontWeight: 700,
                                    }}
                                >
                                    {scheduleEntries.length}
                                </Typography>
                            </Box>
                        </Stack>
                    </CardContent>
                </Card>
            </Box>

            {items.length === 0 ? (
                <Card>
                    <CardContent>
                        <Box
                            sx={{
                                py: 6,
                                textAlign: 'center',
                            }}
                        >
                            <CalendarMonthRoundedIcon
                                sx={{
                                    fontSize: 48,
                                    color:
                                        'text.secondary',
                                    mb: 1.5,
                                }}
                            />

                            <Typography
                                variant="h6"
                                sx={{ mb: 0.5 }}
                            >
                                {tr('noClassSchedule')}
                            </Typography>

                            <Typography
                                color="text.secondary"
                                sx={{ fontSize: 13 }}
                            >
                                {tr('noCoursesAreRegisteredInThe')}
                            </Typography>
                        </Box>
                    </CardContent>
                </Card>
            ) : (
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: {
                            xs: '1fr',
                            xl: 'minmax(0, 1fr) 340px',
                        },
                        gap: 2.5,
                        alignItems: 'start',
                    }}
                >
                    <Stack spacing={2}>
                        <Typography
                            variant="h6"
                            sx={{
                                fontWeight: 700,
                            }}
                        >
                            {tr('weeklySchedule')}
                        </Typography>

                        {orderedDays.length ===
                            0 ? (
                            <Alert severity="info">
                                {tr('theCoursesAreRegisteredButThe')}
                            </Alert>
                        ) : (
                            orderedDays.map((day) => {
                                const entries =
                                    groupedByDay.get(
                                        day,
                                    ) ?? [];

                                return (
                                    <Card key={day}>
                                        <CardContent
                                            sx={{
                                                p: '22px !important',
                                            }}
                                        >
                                            <Stack
                                                direction="row"
                                                spacing={1}
                                                sx={{
                                                    alignItems:
                                                        'center',
                                                    mb: 2,
                                                }}
                                            >
                                                <CalendarMonthRoundedIcon color="primary" />

                                                <Typography
                                                    variant="h6"
                                                    sx={{
                                                        fontWeight:
                                                            700,
                                                    }}
                                                >
                                                    {DAY_LABELS[
                                                        day
                                                    ] ?? day}
                                                </Typography>

                                                <Chip
                                                    size="small"
                                                    label={tr('lecture', { count: entries.length })}
                                                />
                                            </Stack>

                                            <Divider
                                                sx={{ mb: 2 }}
                                            />

                                            <Stack spacing={1.5}>
                                                {entries.map(
                                                    (entry) => (
                                                        <Box
                                                            key={
                                                                entry.id
                                                            }
                                                            sx={{
                                                                display:
                                                                    'grid',
                                                                gridTemplateColumns:
                                                                {
                                                                    xs: '1fr',
                                                                    md: '150px minmax(0, 1fr)',
                                                                },
                                                                gap: 2,
                                                                p: 2,
                                                                border:
                                                                    '1px solid',
                                                                borderColor:
                                                                    'divider',
                                                                borderRadius:
                                                                    2,
                                                            }}
                                                        >
                                                            <Box>
                                                                <Stack
                                                                    direction="row"
                                                                    spacing={0.7}
                                                                    sx={{
                                                                        alignItems:
                                                                            'center',
                                                                    }}
                                                                >
                                                                    <AccessTimeRoundedIcon
                                                                        sx={{
                                                                            fontSize:
                                                                                18,
                                                                            color:
                                                                                'text.secondary',
                                                                        }}
                                                                    />

                                                                    <Typography
                                                                        sx={{
                                                                            fontWeight:
                                                                                700,
                                                                        }}
                                                                    >
                                                                        {
                                                                            entry.startTime
                                                                        }
                                                                        {' - '}
                                                                        {
                                                                            entry.endTime
                                                                        }
                                                                    </Typography>
                                                                </Stack>
                                                            </Box>

                                                            <Box>
                                                                <Stack
                                                                    direction="row"
                                                                    spacing={1}
                                                                    useFlexGap
                                                                    sx={{
                                                                        flexWrap:
                                                                            'wrap',
                                                                        mb: 0.7,
                                                                    }}
                                                                >
                                                                    {shownCode(entry.item.course.code) && <Chip size="small" label={entry.item.course.code} />}

                                                                    <Chip
                                                                        size="small"
                                                                        variant="outlined"
                                                                        label={tr('section3', { sectionNumber: entry.item.section.sectionNumber })}
                                                                    />
                                                                </Stack>

                                                                <Typography
                                                                    sx={{
                                                                        fontWeight:
                                                                            700,
                                                                        mb: 1,
                                                                    }}
                                                                >
                                                                    {
                                                                        tTerm(entry
                                                                            .item
                                                                            .course
                                                                            .nameAr)
                                                                    }
                                                                </Typography>

                                                                <Stack
                                                                    direction={{
                                                                        xs: 'column',
                                                                        sm: 'row',
                                                                    }}
                                                                    spacing={2}
                                                                    useFlexGap
                                                                    sx={{
                                                                        flexWrap:
                                                                            'wrap',
                                                                    }}
                                                                >
                                                                    <Stack
                                                                        direction="row"
                                                                        spacing={0.7}
                                                                        sx={{
                                                                            alignItems:
                                                                                'center',
                                                                        }}
                                                                    >
                                                                        <PersonOutlineRoundedIcon
                                                                            sx={{
                                                                                fontSize:
                                                                                    17,
                                                                                color:
                                                                                    'text.secondary',
                                                                            }}
                                                                        />

                                                                        <Typography
                                                                            color="text.secondary"
                                                                            sx={{
                                                                                fontSize:
                                                                                    12,
                                                                            }}
                                                                        >
                                                                            {entry
                                                                                .item
                                                                                .section
                                                                                .teacher
                                                                                ?.name ??
                                                                                tr('instructorNotSet')}
                                                                        </Typography>
                                                                    </Stack>

                                                                    <Stack
                                                                        direction="row"
                                                                        spacing={0.7}
                                                                        sx={{
                                                                            alignItems:
                                                                                'center',
                                                                        }}
                                                                    >
                                                                        <MeetingRoomOutlinedIcon
                                                                            sx={{
                                                                                fontSize:
                                                                                    17,
                                                                                color:
                                                                                    'text.secondary',
                                                                            }}
                                                                        />

                                                                        <Typography
                                                                            color="text.secondary"
                                                                            sx={{
                                                                                fontSize:
                                                                                    12,
                                                                            }}
                                                                        >
                                                                            {entry
                                                                                .item
                                                                                .section
                                                                                .classroom
                                                                                ?.name ??
                                                                                tr('roomNotSet')}
                                                                        </Typography>
                                                                    </Stack>
                                                                </Stack>
                                                            </Box>
                                                        </Box>
                                                    ),
                                                )}
                                            </Stack>
                                        </CardContent>
                                    </Card>
                                );
                            })
                        )}
                    </Stack>

                    <Card
                        sx={{
                            position: {
                                xl: 'sticky',
                            },
                            top: {
                                xl: 24,
                            },
                        }}
                    >
                        <CardContent
                            sx={{
                                p: '22px !important',
                            }}
                        >
                            <Typography
                                variant="h6"
                                sx={{
                                    fontWeight: 700,
                                    mb: 2,
                                }}
                            >
                                {tr('registeredCourses')}
                            </Typography>

                            <Divider sx={{ mb: 2 }} />

                            <Stack spacing={1.5}>
                                {items.map((item) => (
                                    <Box
                                        key={item.id}
                                        sx={{
                                            p: 1.5,
                                            border:
                                                '1px solid',
                                            borderColor:
                                                'divider',
                                            borderRadius: 2,
                                        }}
                                    >
                                        <Stack
                                            direction="row"
                                            sx={{
                                                justifyContent:
                                                    'space-between',
                                                gap: 1,
                                                mb: 0.7,
                                            }}
                                        >
                                            <Typography
                                                sx={{
                                                    fontWeight: 700,
                                                    fontSize: 14,
                                                }}
                                            >
                                                {
                                                    tTerm(item.course
                                                        .nameAr)
                                                }
                                            </Typography>

                                            {shownCode(item.course.code) && <Chip size="small" label={item.course.code} />}
                                        </Stack>

                                        <Typography
                                            color="text.secondary"
                                            sx={{
                                                fontSize: 12,
                                            }}
                                        >
                                            {tr('sectionHour', { sectionNumber: item.section
                                                    .sectionNumber, count: item.course
                                                    .credits })}
                                        </Typography>
                                    </Box>
                                ))}
                            </Stack>
                        </CardContent>
                    </Card>
                </Box>
            )}
        </Box>
    );
}