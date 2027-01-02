package controllers_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	routes "steadylearn-api/src/api/v1"
	"steadylearn-api/src/api/v1/controllers"
	"steadylearn-api/src/core"
	"steadylearn-api/src/services"
	"steadylearn-api/tests/testutil"
)

func TestSavedRoutes(t *testing.T) {
	testutil.UseDB(t)
	userId := uuid.New()
	router := enrollmentRouter(userId)
	router.PUT("/courses/:id/saved", controllers.SaveCourse)
	router.DELETE("/courses/:id/saved", controllers.UnsaveCourse)
	require.NoError(t, core.DB.Exec(`UPDATE courses SET published_at = NULL WHERE slug = 'replication-consensus'`).Error)

	// storage-engines is not free, and the member has no subscription;
	// estimation is free, so they can start it.
	steps := []struct {
		name, method, path string
		status             int
	}{
		{"remove before saving", http.MethodDelete, "/courses/storage-engines/saved", http.StatusNoContent},
		{"save", http.MethodPut, "/courses/storage-engines/saved", http.StatusNoContent},
		{"save again", http.MethodPut, "/courses/storage-engines/saved", http.StatusNoContent},
		{"remove", http.MethodDelete, "/courses/storage-engines/saved", http.StatusNoContent},
		{"save an unknown course", http.MethodPut, "/courses/missing/saved", http.StatusNotFound},
		{"remove an unknown course", http.MethodDelete, "/courses/missing/saved", http.StatusNotFound},
		{"save an unpublished course", http.MethodPut, "/courses/replication-consensus/saved", http.StatusNotFound},
		{"remove an unpublished course", http.MethodDelete, "/courses/replication-consensus/saved", http.StatusNotFound},
		{"start a course", http.MethodPut, "/courses/estimation/enrollment", http.StatusCreated},
		{"save a started course", http.MethodPut, "/courses/estimation/saved", http.StatusConflict},
		{"remove a started course", http.MethodDelete, "/courses/estimation/saved", http.StatusNoContent},
	}
	for _, step := range steps {
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), step.method, step.path, nil))
		assert.Equal(t, step.status, rec.Code, step.name)
		if step.status == http.StatusNoContent {
			assert.Empty(t, rec.Body.String(), step.name)
		}
	}
}

func TestSavedRoutesNeedAToken(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	routes.RegisterV1Routes(router)

	for _, method := range []string{http.MethodPut, http.MethodDelete} {
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), method, "/v1/courses/storage-engines/saved", nil))
		assert.Equal(t, http.StatusUnauthorized, rec.Code, method)
	}
}

func TestGetCatalogServesAMemberTheirSavedCourses(t *testing.T) {
	testutil.UseDB(t)
	cache := testutil.UseCache(t)
	userId := uuid.New()
	require.NoError(t, services.SaveCourse(context.Background(), userId, "storage-engines"))
	_, _, err := services.Enroll(context.Background(), userId, "estimation")
	require.NoError(t, err)

	// The member asks first, so a visitor is served the catalog they cached.
	for _, caller := range []struct {
		name         string
		userId       uuid.UUID
		saved        string // the field as sent, or empty when it is not
		cacheControl string
	}{
		{"a member", userId, `["storage-engines"]`, "private, no-cache"},
		{"a member with none", uuid.New(), `[]`, "private, no-cache"},
		{"a visitor", uuid.Nil, "", "public, max-age=60, s-maxage=3600"},
	} {
		rec, _ := getCatalog(t, caller.userId)
		var fields map[string]json.RawMessage
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &fields), caller.name)
		assert.Equal(t, caller.saved, string(fields["saved"]), caller.name)
		assert.Equal(t, caller.cacheControl, rec.Header().Get("Cache-Control"), caller.name)
	}

	entry, err := cache.Get(services.CatalogCacheKey())
	require.NoError(t, err)
	assert.NotContains(t, entry, `"saved"`, "the cached catalog holds nothing of a member's")
	assert.NotContains(t, entry, `"enrollments"`)
}
