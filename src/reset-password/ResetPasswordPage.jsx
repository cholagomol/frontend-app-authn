import { useEffect, useState } from 'react';

import { getConfig } from '@edx/frontend-platform';
import { useIntl } from '@edx/frontend-platform/i18n';
import {
  Form,
  Icon,
  Spinner,
} from '@openedx/paragon';
import { ChevronLeft } from '@openedx/paragon/icons';
import { Helmet } from 'react-helmet';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { validatePassword } from './data/api';
import { useResetPassword, useValidateToken } from './data/apiHook';
import {
  FORM_SUBMISSION_ERROR, PASSWORD_RESET, PASSWORD_RESET_ERROR, PASSWORD_VALIDATION_ERROR, TOKEN_STATE,
} from './data/constants';
import messages from './messages';
import ResetPasswordFailure from './ResetPasswordFailure';
import { PasswordField } from '../common-components';
import {
  LETTER_REGEX, LOGIN_PAGE, NUMBER_REGEX, RESET_PAGE,
} from '../data/constants';
import { getAllPossibleQueryParams, updatePathWithQueryParams, windowScrollTo } from '../data/utils';
import { RegisterProvider } from '../register/components/RegisterContext';

const ResetPasswordPageInner = () => {
  const { formatMessage } = useIntl();
  const newPasswordError = formatMessage(messages['password.validation.message']);
  const { token } = useParams();
  const navigate = useNavigate();

  const [status, setStatus] = useState(TOKEN_STATE.PENDING);
  const [validatedToken, setValidatedToken] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formErrors, setFormErrors] = useState({});
  const [errorCode, setErrorCode] = useState(null);

  // React Query hooks
  const { mutate: validateResetToken } = useValidateToken();
  const { mutate: resetUserPassword, isPending: isResetting } = useResetPassword();

  useEffect(() => {
    if (status !== TOKEN_STATE.PENDING && status !== PASSWORD_RESET_ERROR) {
      setErrorCode(status);
    }
    if (status === PASSWORD_VALIDATION_ERROR) {
      setFormErrors({ newPassword: newPasswordError });
    }
  }, [status, newPasswordError]);

  useEffect(() => {
    if (token && status === TOKEN_STATE.PENDING) {
      validateResetToken(token, {
        onSuccess: (data) => {
          const { is_valid: isValid, token: tokenValue } = data;
          if (isValid) {
            setStatus(TOKEN_STATE.VALID);
            setValidatedToken(tokenValue);
          } else {
            setStatus(PASSWORD_RESET.INVALID_TOKEN);
          }
        },
        onError: (error) => {
          if (error.response?.status === 429) {
            setStatus(PASSWORD_RESET.FORBIDDEN_REQUEST);
          } else {
            setStatus(PASSWORD_RESET.INTERNAL_SERVER_ERROR);
          }
        },
      });
    }
  }, [token, status, validateResetToken]);

  const validatePasswordFromBackend = async (password) => {
    let errorMessage = '';
    try {
      const payload = {
        reset_password_page: true,
        password,
      };
      errorMessage = await validatePassword(payload);
    } catch (err) {
      errorMessage = '';
    }
    setFormErrors({ ...formErrors, newPassword: errorMessage });
  };

  const validateInput = (name, value) => {
    switch (name) {
      case 'newPassword':
        if (!value || !LETTER_REGEX.test(value) || !NUMBER_REGEX.test(value) || value.length < 8) {
          formErrors.newPassword = formatMessage(messages['password.validation.message']);
        } else {
          validatePasswordFromBackend(value);
        }
        break;
      case 'confirmPassword':
        if (!value) {
          formErrors.confirmPassword = formatMessage(messages['confirm.your.password']);
        } else if (value !== newPassword) {
          formErrors.confirmPassword = formatMessage(messages['passwords.do.not.match']);
        } else {
          formErrors.confirmPassword = '';
        }
        break;
      default:
        break;
    }
    setFormErrors({ ...formErrors });
    return !Object.values(formErrors).some(x => (x !== ''));
  };

  const handleOnBlur = (event) => {
    const { name, value } = event.target;
    validateInput(name, value);
  };

  const handleConfirmPasswordChange = (e) => {
    const { value } = e.target;

    setConfirmPassword(value);
    validateInput('confirmPassword', value);
  };

  const handleOnFocus = (e) => {
    setFormErrors({ ...formErrors, [e.target.name]: '' });
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const isPasswordValid = validateInput('newPassword', newPassword);
    const isPasswordConfirmed = validateInput('confirmPassword', confirmPassword);

    if (isPasswordValid && isPasswordConfirmed) {
      const formPayload = {
        new_password1: newPassword,
        new_password2: confirmPassword,
      };
      const params = getAllPossibleQueryParams();
      resetUserPassword({ formPayload, token: validatedToken, params }, {
        onSuccess: (data) => {
          const { reset_status: resetStatus } = data;
          if (resetStatus) {
            setStatus('success');
          }
        },
        onError: (error) => {
          const data = error.response?.data;
          const { token_invalid: tokenInvalid, err_msg: resetErrors } = data || {};
          if (tokenInvalid) {
            setStatus(PASSWORD_RESET.INVALID_TOKEN);
          } else {
            setStatus(PASSWORD_VALIDATION_ERROR);
            setErrorMsg(resetErrors);
          }
        },
      });
    } else {
      setErrorCode(FORM_SUBMISSION_ERROR);
      windowScrollTo({ left: 0, top: 0, behavior: 'smooth' });
    }
  };

  if (status === TOKEN_STATE.PENDING) {
    return <Spinner animation="border" variant="primary" className="spinner--position-centered" />;
  }
  if (status === PASSWORD_RESET_ERROR || status === PASSWORD_RESET.INVALID_TOKEN) {
    navigate(updatePathWithQueryParams(RESET_PAGE), { state: { status } });
  }
  if (status === 'success') {
    navigate(updatePathWithQueryParams(LOGIN_PAGE), { state: { showResetPasswordSuccessBanner: true } });
  }

  // KKU: the same collage card as Sign in, Register and Reset password (ForgotPasswordPage)
  return (
    <div className="kku-auth-wrapper">
      <Helmet>
        <title>
          {formatMessage(messages['reset.password.page.title'], { siteName: getConfig().SITE_NAME })}
        </title>
      </Helmet>

      <div className="kku-auth-card">
        <div className="kku-left-panel">
          <div className="kku-overlay">
            <div className="overlay-text-top">Learning with Us</div>
            <div className="overlay-text-bottom">KKU Academy</div>
          </div>
        </div>

        <div className="kku-right-panel">
          <Link to={updatePathWithQueryParams(LOGIN_PAGE)} className="kku-back-link">
            <Icon src={ChevronLeft} />
            <span>{formatMessage(messages['sign.in'])}</span>
          </Link>

          <div id="main-content">
            <ResetPasswordFailure errorCode={errorCode} errorMsg={errorMsg} />
            <h2 className="kku-title">{formatMessage(messages['reset.password'])}</h2>
            <p className="kku-subtitle">{formatMessage(messages['reset.password.page.instructions'])}</p>
            <Form id="set-reset-password-form" name="set-reset-password-form" onSubmit={handleSubmit}>
              <PasswordField
                name="newPassword"
                value={newPassword}
                handleChange={(e) => setNewPassword(e.target.value)}
                handleBlur={handleOnBlur}
                handleFocus={handleOnFocus}
                errorMessage={formErrors.newPassword}
                floatingLabel={formatMessage(messages['new.password.label'])}
              />
              <PasswordField
                name="confirmPassword"
                value={confirmPassword}
                handleChange={handleConfirmPasswordChange}
                handleFocus={handleOnFocus}
                errorMessage={formErrors.confirmPassword}
                showRequirements={false}
                floatingLabel={formatMessage(messages['confirm.password.label'])}
              />
              <button
                id="submit-new-password"
                name="submit-new-password"
                type="submit"
                className="kku-gradient-btn"
                disabled={isResetting}
              >
                {isResetting ? <Spinner animation="border" size="sm" /> : formatMessage(messages['reset.password'])}
              </button>
            </Form>
          </div>
        </div>
      </div>
    </div>
  );
};

const ResetPasswordPage = (props) => (
  <RegisterProvider>
    <ResetPasswordPageInner {...props} />
  </RegisterProvider>
);

export default ResetPasswordPage;
