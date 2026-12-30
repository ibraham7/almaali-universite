import { tr } from './i18n';
import { dir, joinList, tc, tTerm } from '../../i18n';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { Box, Button, Card, CardContent, Checkbox, CircularProgress, Divider, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';

import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import axios from 'axios';

import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import GradingRoundedIcon from '@mui/icons-material/GradingRounded';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';

import {
  universityColors,
} from '../../theme/theme';

import {
  getUniversities,
  type University,
} from '../../api/university';

import {
  createGradeScale,
  getGradeScales,
  updateGradeScale,
  type GradeScale,
} from '../../api/gradeScales';

interface FormState {
  label: string;
  minScore: string;
  maxScore: string;
  gradePoint: string;
  passed: boolean;
  isActive: boolean;
}

const emptyForm: FormState = {
  label: '',
  minScore: '',
  maxScore: '',
  gradePoint: '',
  passed: true,
  isActive: true,
};

function getErrorMessage(
  error: unknown,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const data =
      error.response?.data as
        | {
            message?:
              | string
              | string[];
          }
        | undefined;

    if (
      Array.isArray(
        data?.message,
      )
    ) {
      return joinList(data.message);
    }

    if (
      typeof data?.message ===
      'string'
    ) {
      return data.message;
    }
  }

  if (
    error instanceof Error
  ) {
    return error.message;
  }

  return tc('anUnexpectedErrorOccurred');
}

export default function GradeScalePage() {
  const [
    universities,
    setUniversities,
  ] =
    useState<University[]>([]);

  const [
    universityId,
    setUniversityId,
  ] =
    useState('');

  const [
    scales,
    setScales,
  ] =
    useState<GradeScale[]>([]);

  const [
    form,
    setForm,
  ] =
    useState<FormState>(
      emptyForm,
    );

  const [
    editingId,
    setEditingId,
  ] =
    useState<string | null>(
      null,
    );

  const [
    loading,
    setLoading,
  ] =
    useState(true);

  const [
    saving,
    setSaving,
  ] =
    useState(false);

  const [
    error,
    setError,
  ] =
    useState('');

  const [
    success,
    setSuccess,
  ] =
    useState('');

  const loadScales =
    useCallback(
      async (
        selectedUniversityId: string,
      ) => {
        if (
          !selectedUniversityId
        ) {
          setScales([]);
          return;
        }

        const data =
          await getGradeScales(
            selectedUniversityId,
          );

        setScales(data);
      },
      [],
    );

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);

        const data =
          await getUniversities();

        setUniversities(data);

        const firstId =
          data[0]?.id ?? '';

        setUniversityId(
          firstId,
        );

        if (firstId) {
          await loadScales(
            firstId,
          );
        }
      } catch (
        requestError
      ) {
        setError(
          getErrorMessage(
            requestError,
          ),
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [loadScales]);

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
  }

  async function handleSave() {
    if (!universityId) {
      setError(
        tr('chooseTheUniversityFirst'),
      );
      return;
    }

    const minScore =
      Number(form.minScore);

    const maxScore =
      Number(form.maxScore);

    const gradePoint =
      Number(form.gradePoint);

    if (
      !form.label.trim()
    ) {
      setError(
        tr('theRatingCodeOrNameIs'),
      );
      return;
    }

    if (
      !Number.isFinite(
        minScore,
      ) ||
      !Number.isFinite(
        maxScore,
      ) ||
      !Number.isFinite(
        gradePoint,
      )
    ) {
      setError(
        tr('checkTheNumberValues'),
      );
      return;
    }

    try {
      setSaving(true);
      setError('');
      setSuccess('');

      if (editingId) {
        await updateGradeScale(
          editingId,
          {
            label:
              form.label.trim(),
            minScore,
            maxScore,
            gradePoint,
            passed:
              form.passed,
            isActive:
              form.isActive,
          },
        );

        setSuccess(
          tr('theRatingWasUpdatedSuccessfully'),
        );
      } else {
        await createGradeScale({
          universityId,
          label:
            form.label.trim(),
          minScore,
          maxScore,
          gradePoint,
          passed:
            form.passed,
          isActive:
            form.isActive,
        });

        setSuccess(
          tr('theRatingWasAddedSuccessfully'),
        );
      }

      resetForm();

      await loadScales(
        universityId,
      );
    } catch (
      requestError
    ) {
      setError(
        getErrorMessage(
          requestError,
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  function beginEdit(
    scale: GradeScale,
  ) {
    setEditingId(
      scale.id,
    );

    setForm({
      label:
        scale.label,

      minScore:
        String(
          scale.minScore,
        ),

      maxScore:
        String(
          scale.maxScore,
        ),

      gradePoint:
        String(
          scale.gradePoint,
        ),

      passed:
        scale.passed,

      isActive:
        scale.isActive,
    });

    setError('');
    setSuccess('');
  }


  if (loading) {
    return (
      <Box
        sx={{
          minHeight: 400,
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box
      dir={dir}
      sx={{
        width: '100%',
      }}
    >
      <PageHeader icon={<GradingRoundedIcon />} tone="gold">
        <Box>
        <Typography
          variant="h4" component="h1"
          sx={{
            fontSize: {
              xs: 22,
              md: 26,
            },
            fontWeight: 700,
            color:
              universityColors.navyDark,
          }}
        >
          {tr('gradingScale')}
        </Typography>

        <Typography
          sx={{
            mt: 0.7,
            fontSize: 12.5,
            color:
              universityColors.textSecondary,
          }}
        >
          {tr('setTheGradeRangesGpaPoints')}
        </Typography>
        </Box>
      </PageHeader>

      {error && (
        <Alert
          severity="error"
          onClose={() =>
            setError('')
          }
          sx={{ mb: 2 }}
        >
          {error}
        </Alert>
      )}

      {success && (
        <Alert
          severity="success"
          onClose={() =>
            setSuccess('')
          }
          sx={{ mb: 2 }}
        >
          {success}
        </Alert>
      )}

      <Card
        sx={{
          mb: 2.5,
          boxShadow: 'none',
        }}
      >
        <CardContent>
          <TextField
            select
            fullWidth
            label={tc('university')}
            value={universityId}
            onChange={async (
              event,
            ) => {
              const value =
                event.target.value;

              setUniversityId(
                value,
              );

              resetForm();

              await loadScales(
                value,
              );
            }}
          >
            {universities.map(
              (university) => (
                <MenuItem
                  key={
                    university.id
                  }
                  value={
                    university.id
                  }
                >
                  {
                    tTerm(university.nameAr)
                  }
                </MenuItem>
              ),
            )}
          </TextField>
        </CardContent>
      </Card>

      <Card
        sx={{
          mb: 2.5,
          boxShadow: 'none',
        }}
      >
        <CardContent>
          <Typography
            sx={{
              mb: 2,
              fontSize: 16,
              fontWeight: 700,
            }}
          >
            {editingId
              ? tr('editTheRating')
              : tr('addARating')}
          </Typography>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                md: 'repeat(4, minmax(0, 1fr))',
              },
              gap: 2,
            }}
          >
            <TextField
              label={tr('rating')}
              value={
                form.label
              }
              onChange={(
                event,
              ) =>
                setForm(
                  (current) => ({
                    ...current,
                    label:
                      event.target
                        .value,
                  }),
                )
              }
            />

            <TextField
              type="number"
              label={tr('fromGrade')}
              value={
                form.minScore
              }
              onChange={(
                event,
              ) =>
                setForm(
                  (current) => ({
                    ...current,
                    minScore:
                      event.target
                        .value,
                  }),
                )
              }
            />

            <TextField
              type="number"
              label={tr('toGrade')}
              value={
                form.maxScore
              }
              onChange={(
                event,
              ) =>
                setForm(
                  (current) => ({
                    ...current,
                    maxScore:
                      event.target
                        .value,
                  }),
                )
              }
            />

            <TextField
              type="number"
              label={tr('gpaPoints')}
              value={
                form.gradePoint
              }
              onChange={(
                event,
              ) =>
                setForm(
                  (current) => ({
                    ...current,
                    gradePoint:
                      event.target
                        .value,
                  }),
                )
              }
            />
          </Box>

          <Stack
            direction={{
              xs: 'column',
              sm: 'row',
            }}
            spacing={2}
            sx={{
              mt: 2,
              alignItems: {
                sm: 'center',
              },
            }}
          >
            <FormControlLabel
              control={
                <Checkbox
                  checked={
                    form.passed
                  }
                  onChange={(
                    event,
                  ) =>
                    setForm(
                      (
                        current,
                      ) => ({
                        ...current,
                        passed:
                          event
                            .target
                            .checked,
                      }),
                    )
                  }
                />
              }
              label={tr('passed')}
            />

            <FormControlLabel
              control={
                <Checkbox
                  checked={
                    form.isActive
                  }
                  onChange={(
                    event,
                  ) =>
                    setForm(
                      (
                        current,
                      ) => ({
                        ...current,
                        isActive:
                          event
                            .target
                            .checked,
                      }),
                    )
                  }
                />
              }
              label={tr('active2')}
            />

            <Box
              sx={{
                flex: 1,
              }}
            />

            {editingId && (
              <Button
                variant="outlined"
                onClick={
                  resetForm
                }
              >
                {tr('cancelEditing')}
              </Button>
            )}

            <Button
              variant="contained"
              startIcon={
                saving ? (
                  <CircularProgress
                    size={17}
                    color="inherit"
                  />
                ) : editingId ? (
                  <SaveRoundedIcon />
                ) : (
                  <AddRoundedIcon />
                )
              }
              disabled={saving}
              onClick={() =>
                void handleSave()
              }
            >
              {editingId
                ? tr('saveTheChange')
                : tr('add')}
            </Button>
          </Stack>
        </CardContent>
      </Card>

      <Stack spacing={1.5}>
        {scales.length === 0 && (
          <Alert severity="info">
            {tr('thereIsNoGradingScaleYet')}
          </Alert>
        )}

        {scales.map(
          (scale) => (
            <Card
              key={scale.id}
              sx={{
                boxShadow:
                  'none',
              }}
            >
              <CardContent>
                <Box
                  sx={{
                    display:
                      'flex',
                    flexDirection:
                      {
                        xs: 'column',
                        md: 'row',
                      },
                    alignItems:
                      {
                        md: 'center',
                      },
                    justifyContent:
                      'space-between',
                    gap: 2,
                  }}
                >
                  <Box>
                    <Typography
                      sx={{
                        fontSize:
                          16,
                        fontWeight:
                          700,
                      }}
                    >
                      {
                        tTerm(scale.label)
                      }
                    </Typography>

                    <Typography
                      color="text.secondary"
                      sx={{
                        mt: 0.4,
                        fontSize:
                          12,
                      }}
                    >
                      {tr('fromToPoints', { minScore: scale.minScore, maxScore: scale.maxScore, gradePoint: scale.gradePoint, v3: scale.passed
                        ? tr('passed')
                        : tr('failed'), v4: scale.isActive
                        ? tr('active2')
                        : tr('notActive3') })}
                    </Typography>
                  </Box>

                  <Stack
                    direction="row"
                    spacing={1}
                  >
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={
                        <EditRoundedIcon />
                      }
                      onClick={() =>
                        beginEdit(
                          scale,
                        )
                      }
                    >
                      {tr('edit')}
                    </Button>

                  </Stack>
                </Box>
              </CardContent>
            </Card>
          ),
        )}
      </Stack>

      <Divider
        sx={{
          my: 3,
        }}
      />

      <Typography
        sx={{
          fontSize: 11.5,
          color:
            universityColors.textSecondary,
        }}
      >
        {tr('oldResultsKeepTheirPointsAnd')}
      </Typography>
    </Box>
  );
}
