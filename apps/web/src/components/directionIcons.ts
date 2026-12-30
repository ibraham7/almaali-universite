import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { isRtl } from '../i18n';

// أسهم حسب اتجاه القراءة: Next نحو نهاية السطر (متابعة/دخول)، وPrevious نحو بدايته (رجوع).
export const NextArrowIcon = isRtl ? ArrowBackRoundedIcon : ArrowForwardRoundedIcon;
export const PreviousArrowIcon = isRtl ? ArrowForwardRoundedIcon : ArrowBackRoundedIcon;
export const NextChevronIcon = isRtl ? ChevronLeftRoundedIcon : ChevronRightRoundedIcon;
export const PreviousChevronIcon = isRtl ? ChevronRightRoundedIcon : ChevronLeftRoundedIcon;
